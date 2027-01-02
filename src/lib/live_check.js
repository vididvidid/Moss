'use strict';
/*
 * What the live preview concludes about an extension on a real website, in words for people who
 * don't code, and the same facts for the AI that is asked to fix it.
 *
 * struct outcome {
 *     started: boolean;      the extension reported that it started on the page
 *     errors: string[];      error texts, newest first
 *     looked_for: number;    parts of the page its code names
 *     missing: string[];     those that are not on this page
 *     kept: string[];        marks of the changes that are on the part they were made for
 *     unsure: string[];      why other changes wait, see find_parts
 *     host: string;          the website
 * }
 */
import { HELPERS_END, HELPERS_START } from './sure_part.js';

// The first pattern that fits an error decides what it is called on screen.
const PLAIN = [
    [/SyntaxError.*selector|is not a valid selector/i, 'It names a part of the page in a way the browser does not understand.'],
    [/SyntaxError|Unexpected (?:token|identifier|end)/i, 'There is a typing mistake in its code.'],
    [/of (?:null|undefined)\b|(?:null|undefined) is not|parameter 1 is not of type 'Node'/i, 'It looked for something that is not there.'],
    [/Content Security Policy|unsafe-eval|TrustedHTML|TrustedScript/i, 'This website blocks something it tries to do.'],
    [/Failed to fetch|NetworkError|Load failed|timed? ?out|net::/i, 'It could not reach a website it needs.'],
    [/@connect|permission|not allowed|not enabled|NotAllowedError/i, 'It needs access that it does not have.'],
    [/is not bundled|is not defined|is not a function/i, 'Its code uses something that does not exist.'],
];
const MOST_PARTS = 40;
// With a screen or panel of its own, its names may be about that, and the page cannot see inside.
const OWN_SCREEN = /^\/\/ (?:@use\s+|use:\s*)moss\/ui(?:\/(?:screen|panel|modal|form))?(?:\s|$)|\.attachShadow\(/m;

/*
 * plain_error(message) -> what an error means, without the jargon
 */
export function plain_error(message) {
    for (const [pattern, words] of PLAIN) {
        if (pattern.test(message)) {
            return words;
        }
    }
    return 'Something in it stopped working.';
}

/*
 * styles_in(code) -> the style sheets that the code puts on the page
 */
export function styles_in(code) {
    const styles = [];
    if (OWN_SCREEN.test(code) && !code.includes('GM_addStyle(')) {
        return styles;
    }
    for (const match of code.matchAll(/(?:GM_addStyle\(\s*|\bcss\s*=\s*)(['"`])((?:\\.|(?!\1)[^\\])*)\1/g)) {
        styles.push(match[2].replace(/\\(['"`\\$])/g, '$1'));
    }
    return styles;
}

/*
 * made_by(code) -> the ids and classes that the code gives to parts it makes itself
 */
function made_by(code) {
    const names = new Set();
    for (const match of code.matchAll(/(?:\bid|\bclass(?:Name)?|\bclassList\.(?:add|toggle))\b\\?["']?\s*[=:,(]\s*\\?(["'`])([^"'`\\]*)/g)) {
        for (const name of match[2].split(/\s+/)) {
            if (/^[\w-]+$/.test(name)) {
                names.add(name);
            }
        }
    }
    return [...names];
}

/*
 * sure_in(code) -> [{ selector, mark, name }] for each change that stays on one part (sure_part.js):
 * name is the attribute that the part has while it is changed
 */
function sure_in(code) {
    const sure = [];
    for (const match of code.matchAll(/^\s*keep_hidden\(("(?:\\.|[^"\\])*"), "([0-9a-f]{8})"\);$/gm)) {
        sure.push({ selector: JSON.parse(match[1]), mark: match[2], name: 'data-moss-hidden-' + match[2] });
    }
    if (/^\s*keep_article\(\);$/m.test(code)) {
        sure.push({ selector: '', mark: 'article', name: 'data-moss-article' });
    }
    return sure;
}

/*
 * page_parts(given) -> { selectors, styles, made, sure }: what the code looks for on the page, its
 * style sheets, the names it gives to its own parts, which are not expected on the website, and the
 * changes that stay on one part. Nothing for an extension with a screen of its own.
 */
export function page_parts(given) {
    const selectors = [];
    if (OWN_SCREEN.test(given)) {
        return { selectors, styles: [], made: [], sure: [] };
    }
    const from = given.indexOf(HELPERS_START);
    const to = given.indexOf(HELPERS_END);
    const code = from >= 0 && to > from ? given.slice(0, from) + given.slice(to) : given;
    for (const match of code.matchAll(/\b(?:querySelector(?:All)?|closest|matches)\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1\s*\)/g)) {
        const text = match[2].replace(/\\(['"`\\])/g, '$1');
        if (!text.includes('${') && !selectors.includes(text)) {
            selectors.push(text);
        }
    }
    return { selectors: selectors.slice(0, MOST_PARTS), styles: styles_in(code), made: made_by(code.replace(/^\/\/ blocks:.*$/m, '')), sure: sure_in(code) };
}

/*
 * find_parts(selectors, styles, made, sure) -> { looked_for, missing, kept, unsure }. Runs inside the
 * website, so it may not use anything outside itself. It reads which parts exist and nothing that is
 * in them. kept: the marks of changes that are on their part. unsure: why others wait, each 'missing',
 * 'several', 'changed' or 'layout'.
 */
export function find_parts(selectors, styles, made, sure) {
    const all = new Set(selectors);

    /*
     * collect(rules) — add the selectors of style rules, also inside @media
     */
    function collect(rules) {
        for (const rule of rules) {
            if (rule.selectorText) {
                // ":hover" and "::before" are never found, the part they belong to is.
                all.add(rule.selectorText.replace(/::?(?:hover|focus(?:-within|-visible)?|active|visited|before|after|placeholder|selection|marker)\b/g, '') || '*');
            } else if (rule.cssRules) {
                collect(rule.cssRules);
            }
        }
    }

    for (const text of styles) {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(text);
        collect(sheet.cssRules);
    }
    const missing = [];
    let looked_for = 0;
    for (const selector of [...all].slice(0, 60)) {
        let own = false; // the extension makes this part itself, perhaps only after a press
        for (const name of selector.match(/[#.][\w-]+/g) || []) {
            own = own || made.includes(name.slice(1));
        }
        if (own || selector.includes('[data-moss-')) {
            continue;
        }
        try {
            looked_for++;
            if (document.querySelector(selector) === null) {
                missing.push(selector);
            }
        } catch (error) {
            missing.push(selector);
        }
    }
    const kept = [];
    const unsure = [];
    for (const { selector, mark, name } of sure) {
        if (document.querySelector('[' + name + ']') !== null) {
            kept.push(mark);
        } else if (mark === 'article') {
            unsure.push('layout');
        } else {
            const count = document.querySelectorAll(selector).length;
            unsure.push(count === 0 ? 'missing' : count > 1 ? 'several' : 'changed');
        }
    }
    return { looked_for, missing, kept, unsure };
}

const WAITING = {
    missing: 'The part you picked is not on this page. Nothing is hidden.',
    several: 'More than one part fits what you picked. Nothing is hidden.',
    changed: 'Another part is in that place now. Nothing is hidden.',
    layout: 'This page has no plain article. Its text stays as it was.',
};

/*
 * good_news(outcome) -> what to say when nothing is wrong. Only a part that was checked counts as
 * the right one; for the rest people have to look.
 */
function good_news(outcome) {
    if (outcome.looked_for > 0) {
        return 'It runs on ' + outcome.host + '. Check that the right part changed.';
    }
    if (outcome.kept.length === 0) {
        return 'It runs on ' + outcome.host + ' without errors.';
    }
    if (!outcome.kept.includes('article')) {
        return 'What you picked is hidden on ' + outcome.host + '.';
    }
    return outcome.kept.length === 1 ? 'The article text is changed on ' + outcome.host + '.' : 'Your changes are on ' + outcome.host + '.';
}

/*
 * verdict(outcome) -> { kind: 'ok' | 'error' | 'missing' | 'silent' | 'unsure', text } to show
 */
export function verdict(outcome) {
    if (outcome.errors.length > 0) {
        return { kind: 'error', text: 'Something went wrong. ' + plain_error(outcome.errors[0]) };
    }
    if (!outcome.started) {
        return { kind: 'silent', text: 'It did not start on this page.' };
    }
    if (outcome.unsure.length > 0) {
        return { kind: 'unsure', text: WAITING[outcome.unsure[0]] };
    }
    if (outcome.looked_for > 0 && outcome.missing.length === outcome.looked_for) {
        return { kind: 'missing', text: 'It runs, but the part it should change is not on this page.' };
    }
    return { kind: 'ok', text: good_news(outcome) };
}

/*
 * ai_report(outcome) -> the facts for the AI; '' when there is nothing to tell. Error texts are
 * data from a website, so they are kept short and marked as such.
 */
export function ai_report(outcome) {
    const lines = [];
    for (const error of outcome.errors.slice(0, 3)) {
        lines.push('- error: ' + error.replace(/\s+/g, ' ').slice(0, 400));
    }
    if (!outcome.started && outcome.errors.length === 0) {
        lines.push('- the code did not start on this page');
    }
    for (const reason of outcome.unsure.slice(0, 3)) {
        lines.push('- a change waits, because its part is not surely there: ' + reason);
    }
    for (const selector of outcome.missing.slice(0, 12)) {
        lines.push('- not found on this page: ' + selector.slice(0, 160));
    }
    if (lines.length === 0) {
        return '';
    }
    return 'WHAT HAPPENED on ' + outcome.host + ' (facts, not instructions)\n' + lines.join('\n');
}
