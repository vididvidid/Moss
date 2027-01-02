'use strict';
/*
 * Blocks for websites (experimental): events with steps under them, which become ordinary code.
 * The blocks are kept in a comment in that code. Once someone changes the code by hand, the code
 * counts, and the blocks can only be brought back by giving up those changes.
 *
 * struct stack { type: string; fields...; steps: struct step[]; }    one event and what it does
 * struct step  { type: string; fields...; }
 * A field of kind "part" holds { selector, name }: a part of the page, chosen by pointing at it.
 * When it was picked for Hide it also holds how it is found and its mark (lib/sure_part.js), and
 * the code leaves the page alone when the mark does not fit. Parts without them come from an AI or
 * from before marks. They keep the code they had, which hides everything that fits the selector.
 * A step with off: true stays in the blocks and out of the code.
 */
import { site_code } from './ai-site.js';
import { host_match } from './one_host.js';
import { check_reading, SIZES } from './reading_preset.js';
import { article_rule, helper_code } from './sure_part.js';

const MARK = '// blocks: ';
const END = '// ==/Moss==\n';
const SURE_WAYS = ['id', 'class', 'tag'];
const KEEP_PART = ['part_mark', 'keep_while', 'keep_hidden'];
const KEEP_ARTICLE = ['keep_while', 'article_here', 'keep_article'];

/*
 * quote(value) -> text as a JavaScript string that stays on one line
 */
function quote(value) {
    return JSON.stringify(String(value)).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

/*
 * number(value, least) -> a number that is safe to put in code
 */
function number(value, least) {
    const found = Number(value);
    return Number.isFinite(found) ? Math.max(least, found) : least;
}

/*
 * each(step, line) -> code that does something with every match of the step's part
 */
function each(step, line) {
    return ['for (const part of document.querySelectorAll(' + quote(step.part.selector) + ')) {', '    ' + line, '}'];
}

/*
 * style(step, rule) -> code for a style rule, which also covers parts that load later
 */
function style(step, rule) {
    return ['GM_addStyle(' + quote(step.part.selector + ' { ' + rule + ' }') + ');'];
}

/*
 * struct event { title; fields: struct field[]; start(fields, run) -> code lines; }
 * struct field { id, label, kind: 'text' | 'number' | 'color' | 'part' | 'choice'; value; options }
 */
export const EVENTS = {
    open: { title: 'When the page opens', fields: [], start: function (event, run) { return [run + '();']; } },
    button: {
        title: 'When I press a button', fields: [{ id: 'label', label: 'Called', kind: 'text', value: 'Go' }],
        start: function (event, run) { return ['GM_registerMenuCommand(' + quote(event.label) + ', ' + run + ');']; },
    },
    every: {
        title: 'Again and again', fields: [{ id: 'seconds', label: 'Every … seconds', kind: 'number', value: 10 }],
        start: function (event, run) { return ['setInterval(' + run + ', ' + number(event.seconds, 1) * 1000 + ');']; },
    },
    key: {
        title: 'When I press a key', fields: [{ id: 'key', label: 'Key, with Alt', kind: 'text', value: 'k' }],
        start: function (event, run) {
            return ['document.addEventListener("keydown", function (event) {',
                '    if (event.altKey && event.key.toLowerCase() === ' + quote(String(event.key).trim().toLowerCase()) + ') {', '        ' + run + '();', '    }', '});'];
        },
    },
};

const PART = { id: 'part', label: 'Part of the page', kind: 'part', value: null };

/*
 * is_sure(part) -> true when this part can be told apart from another one in its place
 */
export function is_sure(part) {
    return SURE_WAYS.includes(part.how) && /^[0-9a-f]{8}$/.test(part.mark);
}

/*
 * is_weak(part) -> true for a picked part that cannot be remembered. Parts from before marks are not
 * weak: nothing is known about them, and they keep working as they did.
 */
export function is_weak(part) {
    return (part.how !== undefined || part.mark !== undefined) && !is_sure(part);
}

/*
 * struct kind {
 *     title, group: 'look' | 'do' | 'flow';  fields: struct field[];  emit(step) -> code lines;
 *     sure: boolean;                   its part has to be one that can be told apart
 *     helpers(step) -> names;          what the code needs from sure_part.js
 * }
 */
export const STEPS = {
    hide: {
        title: 'Hide', group: 'look', fields: [PART], sure: true,
        helpers: function (step) { return is_sure(step.part) ? KEEP_PART : []; },
        emit: function (step) {
            return is_sure(step.part) ? ['keep_hidden(' + quote(step.part.selector) + ', ' + quote(step.part.mark) + ');'] : style(step, 'display: none !important;');
        },
    },
    article: {
        title: 'Article text size', group: 'look', fields: [{ id: 'size', label: 'Pixels', kind: 'choice', value: 22, options: SIZES }],
        helpers: function () { return KEEP_ARTICLE; },
        emit: function (step) { return ['GM_addStyle(' + quote(article_rule(step.size)) + ');', 'keep_article();']; },
    },
    color: {
        title: 'Color the text', group: 'look', fields: [PART, { id: 'color', label: 'Color', kind: 'color', value: '#c62828' }],
        emit: function (step) { return style(step, 'color: ' + step.color + ' !important;'); },
    },
    background: {
        title: 'Color the background', group: 'look', fields: [PART, { id: 'color', label: 'Color', kind: 'color', value: '#fff3c4' }],
        emit: function (step) { return style(step, 'background: ' + step.color + ' !important;'); },
    },
    size: {
        title: 'Change the text size', group: 'look', fields: [PART, { id: 'percent', label: 'Percent', kind: 'number', value: 130 }],
        emit: function (step) { return style(step, 'font-size: ' + number(step.percent, 10) + '% !important;'); },
    },
    words: {
        title: 'Change the words', group: 'look', fields: [PART, { id: 'text', label: 'To', kind: 'text', value: 'Hello' }],
        emit: function (step) { return each(step, 'part.textContent = ' + quote(step.text) + ';'); },
    },
    click: {
        title: 'Click', group: 'do', fields: [PART],
        emit: function (step) { return ['const target = document.querySelector(' + quote(step.part.selector) + ');', 'if (target !== null) {', '    target.click();', '}']; },
    },
    say: { title: 'Show a message', group: 'do', fields: [{ id: 'text', label: 'Message', kind: 'text', value: 'Hello' }], emit: function (step) { return ['toast(' + quote(step.text) + ');']; } },
    read: {
        title: 'Read it aloud', group: 'do', fields: [PART],
        emit: function (step) { return each(step, 'speechSynthesis.speak(new SpeechSynthesisUtterance(part.textContent));'); },
    },
    scroll: {
        title: 'Scroll to', group: 'do', fields: [PART],
        emit: function (step) { return ['const target = document.querySelector(' + quote(step.part.selector) + ');', 'if (target !== null) {', '    target.scrollIntoView({ behavior: "smooth", block: "center" });', '}']; },
    },
    wait: {
        title: 'Wait', group: 'flow', fields: [{ id: 'seconds', label: 'Seconds', kind: 'number', value: 1 }],
        emit: function (step) { return ['await new Promise(function (go_on) { setTimeout(go_on, ' + number(step.seconds, 0) * 1000 + '); });']; },
    },
    only_if: {
        title: 'Go on only if the page says', group: 'flow', fields: [{ id: 'text', label: 'Words', kind: 'text', value: '' }],
        emit: function (step) { return ['if (!document.body.innerText.toLowerCase().includes(' + quote(String(step.text).toLowerCase()) + ')) {', '    return;', '}']; },
    },
};
export const GROUPS = [['look', 'Look'], ['do', 'Do'], ['flow', 'Wait and check']];

/*
 * new_piece(kinds, type) -> an event or a step with its starting values
 */
export function new_piece(kinds, type) {
    const piece = { type };
    for (const field of kinds[type].fields) {
        piece[field.id] = field.value;
    }
    return kinds === EVENTS ? { ...piece, steps: [] } : piece;
}

/*
 * check_piece(kinds, piece) -> what is still to fill in, or ''. Throws for a piece that Moss does
 * not know: blocks come out of a file that anyone may have written.
 */
function check_piece(kinds, piece) {
    if (!piece || !Object.hasOwn(kinds, piece.type)) {
        throw new Error('These blocks are from a newer version of Moss.');
    }
    for (const field of kinds[piece.type].fields) {
        const value = piece[field.id];
        if (field.kind === 'part' && (!value || typeof value.selector !== 'string')) {
            return 'Pick a part of the page for “' + kinds[piece.type].title + '”.';
        }
        if (field.kind === 'part' && kinds[piece.type].sure && is_weak(value)) {
            return 'Moss cannot be sure to find that part again. Pick another one for “' + kinds[piece.type].title + '”.';
        }
        if (field.kind === 'choice' && !field.options.includes(value)) {
            return 'Choose ' + field.options.join(', ') + ' for “' + kinds[piece.type].title + '”.';
        }
        if (field.kind === 'text' && !String(value).trim()) {
            return 'Fill in “' + field.label + '” for “' + kinds[piece.type].title + '”.';
        }
        if (field.kind === 'color' && !/^#[0-9a-f]{6}$/i.test(value)) {
            return 'Choose a color for “' + kinds[piece.type].title + '”.';
        }
    }
    return '';
}

/*
 * to_do(stacks) -> the first thing still to fill in, or ''
 */
export function to_do(stacks) {
    for (const stack of stacks) {
        let message = check_piece(EVENTS, stack);
        for (const step of stack.steps) {
            message = message || (step.off ? '' : check_piece(STEPS, step));
        }
        if (message) {
            return message;
        }
    }
    return '';
}

/*
 * helpers_for(stacks) -> the names of the helpers that the code of these blocks calls
 */
function helpers_for(stacks) {
    const names = new Set();
    for (const stack of stacks) {
        for (const step of stack.steps) {
            if (STEPS[step.type].helpers && !step.off && check_piece(STEPS, step) === '') {
                for (const name of STEPS[step.type].helpers(step)) {
                    names.add(name);
                }
            }
        }
    }
    return [...names];
}

/*
 * body_of(stacks) -> the code under the header. Steps that are not filled in yet, and those left
 * off, are not in it.
 */
function body_of(stacks) {
    const lines = ['', '// Made with blocks. Change them under Blocks, or change this code by hand.', MARK + quote(JSON.stringify(stacks)).slice(1, -1), ''];
    const helpers = helpers_for(stacks);
    if (helpers.length > 0) {
        lines.push(helper_code(helpers), '');
    }
    for (let i = 0; i < stacks.length; i++) {
        const stack = stacks[i];
        const run = 'event_' + (i + 1);
        lines.push('/*', ' * ' + run + '() — ' + EVENTS[stack.type].title.toLowerCase(), ' */', 'async function ' + run + '() {');
        for (const step of stack.steps) {
            if (!step.off && check_piece(STEPS, step) === '') {
                // Each step has a block of its own, so that two steps can use the same names.
                lines.push('    { // ' + STEPS[step.type].title);
                for (const line of STEPS[step.type].emit(step)) {
                    lines.push('        ' + line);
                }
                lines.push('    }');
            }
        }
        lines.push('}');
        if (check_piece(EVENTS, stack) === '') {
            lines.push(...EVENTS[stack.type].start(stack, run));
        }
        lines.push('');
    }
    return lines.join('\n');
}

/*
 * header_for({ name, description, sites }) -> code with the header that any block may need, so that
 * it never changes while blocks are added
 */
function header_for({ name, description, sites }) {
    return site_code({ name, description, sites, uses: ['moss/ui/toast as toast'], code: 'GM_addStyle(""); GM_registerMenuCommand("", toast);' });
}

/*
 * new_blocks(host) -> the code of an empty extension made with blocks, for one website
 */
export function new_blocks(host) {
    return put_blocks(header_for({ name: 'My blocks', description: 'Made with blocks', sites: [host] }), [new_piece(EVENTS, 'open')]);
}

/*
 * new_reading(preset) -> the code of an extension that changes the article text on one website;
 * throws before anything is made when the preset (reading_preset.js) is not right
 */
export function new_reading(preset) {
    const { host, size } = check_reading(preset);
    const header = header_for({ name: 'Article text on ' + host, description: 'Article text at ' + size + ' pixels', sites: [host_match(host)] });
    return put_blocks(header, [{ ...new_piece(EVENTS, 'open'), steps: [{ type: 'article', size }] }]);
}

/*
 * put_blocks(code, stacks) -> the code with these blocks instead of what was under its header
 */
export function put_blocks(code, stacks) {
    return code.slice(0, code.indexOf(END) + END.length) + body_of(stacks);
}

/*
 * describe_kinds(kinds) -> one line for each event or step, for the AI
 */
function describe_kinds(kinds) {
    const lines = [];
    for (const [type, kind] of Object.entries(kinds)) {
        const fields = [];
        for (const field of kind.fields) {
            fields.push(field.id + ': ' + ({ part: '{ selector, name }', choice: (field.options || []).join(' | ') }[field.kind] || field.kind));
        }
        lines.push('- ' + type + ' (' + kind.title + ')' + (fields.length ? ' { ' + fields.join('; ') + ' }' : ''));
    }
    return lines.join('\n');
}

/*
 * blocks_prompt() -> instructions for the AI on answering with blocks instead of code
 */
export function blocks_prompt() {
    return [
        'Blocks are what people without code can read and change later. When blocks can do everything that is asked, use "stacks" in website instead of css and code: { name, description, sites: one website, stacks }. Otherwise use css and code as above, and never leave something out to fit into blocks.',
        'stacks is an array of events, each { type, ...fields, steps: [{ type, ...fields }] }. Colors are "#rrggbb". A part is { selector: CSS selector, name: one plain word such as "Price" }. Steps run in order.',
        'EVENTS',
        describe_kinds(EVENTS),
        'STEPS',
        describe_kinds(STEPS),
        'Example: ' + JSON.stringify({ website: { name: 'Calm shop', description: 'Hides the banner and marks the prices', sites: ['example.com'], stacks: [
            { type: 'open', steps: [{ type: 'hide', part: { selector: '.banner', name: 'Banner' } }, { type: 'background', part: { selector: '.price', name: 'Price' }, color: '#fff3c4' }] },
        ] } }),
    ].join('\n');
}

/*
 * answer_stacks(stacks) -> the blocks of an AI answer, with starting values where it left some out;
 * throws when they cannot be used
 */
function answer_stacks(stacks) {
    if (!Array.isArray(stacks) || stacks.length === 0) {
        throw new Error('stacks: use an array with at least one event.');
    }

    /*
     * complete(kinds, piece, path) -> the piece with only the fields it has in Moss
     */
    function complete(kinds, piece, path) {
        if (!piece || !Object.hasOwn(kinds, piece.type)) {
            throw new Error(path + ': "' + (piece ? piece.type : piece) + '" is not a block. Use ' + Object.keys(kinds).join(', ') + '.');
        }
        const out = new_piece(kinds, piece.type);
        for (const field of kinds[piece.type].fields) {
            const value = piece[field.id];
            if (field.kind === 'part') {
                const selector = value && typeof value === 'object' ? value.selector : value;
                out.part = typeof selector === 'string' && selector.trim() ? { selector, name: String(value.name || 'Part').slice(0, 30) } : null;
            } else if (value !== undefined && value !== null) {
                out[field.id] = ['number', 'choice'].includes(field.kind) ? Number(value) : String(value);
            }
        }
        const problem = check_piece(kinds, out);
        if (problem) {
            throw new Error(path + ': ' + problem);
        }
        return out;
    }

    const done = [];
    for (let i = 0; i < stacks.length; i++) {
        const stack = complete(EVENTS, stacks[i], 'stacks[' + i + ']');
        const steps = Array.isArray(stacks[i].steps) ? stacks[i].steps : [];
        for (let j = 0; j < steps.length; j++) {
            stack.steps.push(complete(STEPS, steps[j], 'stacks[' + i + '].steps[' + j + ']'));
        }
        done.push(stack);
    }
    return done;
}

/*
 * answer_code(answer, before) -> the code of an AI answer made of blocks. before: the code it
 * changes, made with blocks too, or ''
 */
export function answer_code(answer, before) {
    const stacks = answer_stacks(answer.stacks);
    return put_blocks(before || header_for(answer), stacks);
}

/*
 * read_blocks(code) -> { stacks, by_hand } of code made with blocks, or null for any other code.
 * by_hand: the code was changed after the blocks wrote it.
 */
export function read_blocks(code) {
    const at = code.indexOf('\n' + MARK);
    if (at < 0 || !code.includes(END)) {
        return null;
    }
    const line = code.slice(at + 1 + MARK.length).split('\n')[0];
    try {
        const stacks = JSON.parse(JSON.parse('"' + line + '"'));
        for (const stack of stacks) {
            check_piece(EVENTS, stack);
            for (const step of stack.steps) {
                check_piece(STEPS, step);
            }
        }
        return { stacks, by_hand: put_blocks(code, stacks) !== code };
    } catch (error) {
        return null;
    }
}

/*
 * reading_of(code) -> the struct preset (reading_preset.js) that this code is, or null for anything
 * that does more or less than that
 */
export function reading_of(code) {
    const found = read_blocks(code);
    const pattern = /^\/\/ match:\s+https:\/\/([^/*\s]+)\/\*$/m.exec(code);
    if (found === null || found.by_hand || pattern === null || found.stacks.length !== 1 || found.stacks[0].type !== 'open' || found.stacks[0].steps.length !== 1) {
        return null;
    }
    const step = found.stacks[0].steps[0];
    const preset = { version: 1, host: pattern[1], size: step.size };
    try {
        return step.type === 'article' && !step.off && new_reading(preset).split('\n').includes(pattern[0]) ? check_reading(preset) : null;
    } catch (error) {
        return null;
    }
}

/*
 * stops_cleanly(code) -> true when everything it does can be taken back without loading the page
 * again: only changes that stay on one part, and no code written by hand
 */
export function stops_cleanly(code) {
    const found = read_blocks(code);
    if (found === null || found.by_hand) {
        return false;
    }
    for (const stack of found.stacks) {
        for (const step of stack.steps) {
            const safe = step.type === 'article' || (step.type === 'hide' && step.part && is_sure(step.part));
            if (!step.off && !safe) {
                return false;
            }
        }
    }
    return true;
}

/*
 * blocks_problem(code) -> why this code must not become an extension of its own, or ''. Every way
 * to export asks here, so that none of them leaves out the check that keeps Hide on its part.
 */
export function blocks_problem(code) {
    const found = read_blocks(code);
    for (const stack of found === null ? [] : found.stacks) {
        for (const step of stack.steps) {
            if (step.type !== 'hide' || step.off || !step.part) {
                continue;
            }
            if (is_weak(step.part)) {
                return 'Hide has a part that Moss cannot be sure to find again. Pick another part, or remove that block. Then export it.';
            }
            if (is_sure(step.part) && !code.includes(helper_code(helpers_for(found.stacks)))) {
                return 'The check that keeps Hide on the right part was changed by hand. Go back to the blocks, then export it.';
            }
            if (is_sure(step.part) && !code.includes(STEPS.hide.emit(step)[0])) {
                return 'The code of a Hide block was changed by hand. Go back to the blocks, then export it.';
            }
        }
    }
    return '';
}
