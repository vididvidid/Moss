'use strict';
/*
 * Keeping a change on the part of a website it was made for. A selector only says where a part
 * is, and websites move things. So a part also gets a mark, and a change waits while the mark
 * does not fit: nothing is changed when a part is gone, when several fit, or when another part
 * took its place.
 *
 * part_mark, keep_hidden, article_here and keep_article are copied as text into extensions made
 * with blocks (page_blocks.js) and into the example on the website (site/candidate.js). They may
 * use only each other, kept, and what a website's page has. Changing one of them makes every
 * extension that holds the old text count as changed by hand.
 */

// The helpers stand between these lines, so that the live check can skip them.
export const HELPERS_START = '// Helpers from Moss: they keep each change on the part it was made for.';
export const HELPERS_END = '// End of the helpers from Moss.';

// What is being kept already, so that a block that runs again does not start twice.
const kept = new Map();

/*
 * part_mark(selector) -> eight signs that stand for what the one part with this selector is called:
 * its label or its heading. '' when there is not exactly one, or nothing names it. The words
 * themselves are never kept.
 */
export function part_mark(selector) {
    const found = document.querySelectorAll(selector);
    if (found.length !== 1) {
        return '';
    }
    const part = found[0];
    const titles = 'h1, h2, h3, h4, h5, h6';
    const named_by = document.getElementById(part.getAttribute('aria-labelledby') || '');
    const title = named_by || (part.matches(titles) ? part : part.querySelector(titles));
    const words = (part.getAttribute('aria-label') || (title === null ? '' : title.textContent)).replace(/\s+/g, ' ').trim().toLowerCase();
    if (words === '') {
        return '';
    }
    let sum = 2166136261;
    for (const sign of part.localName + ' ' + (part.getAttribute('role') || '') + ' ' + words) {
        sum = Math.imul(sum ^ sign.codePointAt(0), 16777619) >>> 0;
    }
    return sum.toString(16).padStart(8, '0');
}

/*
 * keep_while(name, find) — give the part that find() gives the attribute name, for as long as it
 * is that part. Only this attribute is ever changed, and it goes away again with the part, and
 * when Moss stops the extension on this page.
 */
export function keep_while(name, find) {
    if (kept.has(name)) {
        return;
    }
    let held = null;

    /*
     * check() — the page changed: is it still the same part?
     */
    function check() {
        const found = find();
        if (found !== held) {
            if (held !== null) {
                held.removeAttribute(name);
            }
            if (found !== null) {
                found.setAttribute(name, '');
            }
            held = found;
        }
    }

    const watcher = new MutationObserver(check);
    kept.set(name, watcher);
    watcher.observe(document.documentElement, {
        subtree: true, childList: true, characterData: true, attributes: true,
        attributeFilter: ['id', 'class', 'role', 'aria-label', 'aria-labelledby'],
    });
    check();
    if (typeof GM_info === 'object') {
        document.addEventListener('moss-stop:' + GM_info.script.name, function (event) {
            watcher.disconnect();
            if (held !== null) {
                held.removeAttribute(name);
            }
            held = null;
            kept.delete(name);
            event.preventDefault(); // tells Moss that the page is as it was
        }, { once: true });
    }
}

/*
 * keep_hidden(selector, mark) — hide one part while it is surely the part with this mark
 */
export function keep_hidden(selector, mark) {
    const name = 'data-moss-hidden-' + mark;
    if (kept.has(name)) {
        return;
    }
    const rule = '[' + name + '] { display: none !important; }';
    GM_addStyle(rule);
    keep_while(name, function () {
        return part_mark(selector) === mark ? document.querySelector(selector) : null;
    });
}

/*
 * article_here() -> the article of this page when it has the one layout Moss supports, or null:
 * one article straight inside main, with a main heading and three paragraphs or more, and
 * nothing to fill in, press or answer
 */
export function article_here() {
    const found = document.querySelectorAll('main > article');
    if (found.length !== 1 || found[0].querySelector('h1') === null) {
        return null;
    }
    const busy = 'form, input, textarea, select, button, dialog, [contenteditable], [role=alert], [role=alertdialog], [role=dialog], [role=status]';
    return found[0].querySelector(busy) === null && found[0].querySelectorAll(':scope > p').length >= 3 ? found[0] : null;
}

/*
 * keep_article() — mark the article of this page, for a style rule about its paragraphs
 */
export function keep_article() {
    keep_while('data-moss-article', article_here);
}

/*
 * article_rule(size) -> the style rule for the paragraphs of a marked article
 */
export function article_rule(size) {
    return '[data-moss-article] > p { font-size: ' + size + 'px !important; }';
}

/*
 * helper_code(names) -> the text of these functions, for an extension that uses them
 */
export function helper_code(names) {
    const all = { part_mark, keep_while, keep_hidden, article_here, keep_article };
    const out = [HELPERS_START, 'const kept = new Map();'];
    for (const name of names) {
        out.push(all[name].toString());
    }
    out.push(HELPERS_END);
    return out.join('\n');
}
