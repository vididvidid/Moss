'use strict';
/*
 * Logic blocks: small steps that snap together and compile to a readable action body.
 * Text flows from one block to the next in a variable called "text". This table is the
 * only place a block is defined: the editor, the compiler, the validator and the AI
 * prompt all read it, so a new block needs one new row.
 *
 * struct block_type {
 *     group: string;       palette group, a key of BLOCK_GROUPS
 *     label: string;
 *     hint: string;        one line, shown in the palette and given to the AI
 *     fields: { key, label, kind: 'text'|'number'|'choice', value, options, required, inserts }[];
 *     emit: (values) -> string[];   lines of JavaScript that read and assign "text"
 * }
 * struct block { type: string; [field.key]: string }
 */

export const MAX_BLOCKS = 40;

export const BLOCK_GROUPS = {
    text: 'Change text',
    lines: 'Work with lines',
    logic: 'Decide and calculate',
    browser: 'Use the browser',
    web: 'Use the web',
};

/*
 * quote(value) -> value as a JavaScript string literal
 */
function quote(value) {
    return JSON.stringify(value);
}

/*
 * fill(value, encode) -> an expression for value with {text}, {input}, {date} and {time} filled in
 */
function fill(value, encode) {
    const slots = {
        '{text}': 'text',
        '{input}': 'input.text',
        '{date}': 'new Date().toLocaleDateString()',
        '{time}': 'new Date().toLocaleTimeString()',
    };
    const parts = [];
    for (const piece of value.split(/(\{(?:text|input|date|time)\})/)) {
        if (Object.hasOwn(slots, piece)) {
            parts.push(encode ? 'encodeURIComponent(' + slots[piece] + ')' : slots[piece]);
        } else if (piece !== '') {
            parts.push(quote(piece));
        }
    }
    if (!parts.length || (parts[0] === 'text' && parts.length === 1)) {
        return parts.length ? 'text' : '\'\'';
    }
    if (!parts[0].startsWith('"')) {
        parts.unshift('\'\'');
    }
    return parts.join(' + ');
}

/*
 * emit_lines(body) -> lines that rebuild "text" from a loop over its lines
 */
function emit_lines(body) {
    const out = ['{', '    const kept = [];', '    for (const line of text.split(/\\r?\\n/)) {'];
    for (const line of body) {
        out.push('        ' + line);
    }
    out.push('    }', '    text = kept.join("\\n");', '}');
    return out;
}

const CASES = {
    'UPPERCASE': ['text = text.toUpperCase();'],
    'lowercase': ['text = text.toLowerCase();'],
    'Title Case': ['text = text.toLowerCase().replace(/(^|\\s)\\S/g, function (letter) { return letter.toUpperCase(); });'],
    'Sentence case': ['text = text.toLowerCase().replace(/(^\\s*|[.!?]\\s+)\\S/g, function (start) { return start.toUpperCase(); });'],
};

const PATTERNS = {
    'Links': '/https?:\\/\\/[^\\s<>"\']+/g',
    'Email addresses': '/[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+/g',
    'Numbers': '/-?\\d+(?:\\.\\d+)?/g',
    'Hashtags': '/#[\\p{L}\\p{N}_]+/gu',
};

const COUNTS = {
    'Words': ['text.trim() === "" ? 0 : text.trim().split(/\\s+/).length', 'word'],
    'Characters': ['text.length', 'character'],
    'Lines': ['text === "" ? 0 : text.split(/\\r?\\n/).length', 'line'],
};

export const BLOCKS = {
    tidy: {
        group: 'text', label: 'Tidy spaces', hint: 'Trim the ends and collapse repeated spaces. Lines are joined unless a later step works on lines.', fields: [],
        emit: function (block, keep_lines) {
            return [keep_lines ? 'text = text.trim().replace(/[^\\S\\n]+/g, " ").replace(/ ?\\n\\s*/g, "\\n");' : 'text = text.trim().replace(/\\s+/g, " ");'];
        },
    },
    change_case: {
        group: 'text', label: 'Change case', hint: 'Convert to upper, lower, title or sentence case.',
        fields: [{ key: 'to', label: 'To', kind: 'choice', value: 'UPPERCASE', options: Object.keys(CASES) }],
        emit: function (values) { return CASES[values.to]; },
    },
    replace: {
        group: 'text', label: 'Replace', hint: 'Replace every match of some text.',
        fields: [
            { key: 'find', label: 'Find', kind: 'text', value: 'old', required: true },
            { key: 'with', label: 'Replace with', kind: 'text', value: 'new', inserts: true },
        ],
        emit: function (values) { return ['text = text.split(' + quote(values.find) + ').join(' + fill(values.with) + ');']; },
    },
    write: {
        group: 'text', label: 'Write text', hint: 'Write a message. {text} is the result so far and {input} is the original input.',
        fields: [{ key: 'message', label: 'Message', kind: 'text', value: 'Result: {text}', inserts: true }],
        emit: function (values) { return ['text = ' + fill(values.message) + ';']; },
    },
    shorten: {
        group: 'text', label: 'Shorten', hint: 'Keep only the first characters.',
        fields: [{ key: 'limit', label: 'Characters', kind: 'number', value: '100' }],
        emit: function (values) { return ['if (text.length > ' + values.limit + ') {', '    text = text.slice(0, ' + values.limit + ') + "…";', '}']; },
    },
    pick: {
        group: 'text', label: 'Pick out', hint: 'Keep only the links, email addresses, numbers or hashtags, one per line.',
        fields: [{ key: 'what', label: 'What', kind: 'choice', value: 'Links', options: Object.keys(PATTERNS) }],
        emit: function (values) { return ['text = (text.match(' + PATTERNS[values.what] + ') || []).join("\\n");']; },
    },
    count: {
        group: 'text', label: 'Count', hint: 'Count words, characters or lines. The result looks like "2 words".',
        fields: [{ key: 'what', label: 'What', kind: 'choice', value: 'Words', options: Object.keys(COUNTS) }],
        emit: function (values) {
            const count = COUNTS[values.what];
            return ['{', '    const count = ' + count[0] + ';',
                '    text = count + (count === 1 ? " ' + count[1] + '" : " ' + count[1] + 's");', '}'];
        },
    },
    sort_lines: {
        group: 'lines', label: 'Sort lines', hint: 'Sort lines alphabetically.',
        fields: [{ key: 'order', label: 'Order', kind: 'choice', value: 'A to Z', options: ['A to Z', 'Z to A'] }],
        emit: function (values) {
            const pair = values.order === 'A to Z' ? 'a.localeCompare(b)' : 'b.localeCompare(a)';
            return ['text = text.split(/\\r?\\n/).sort(function (a, b) { return ' + pair + '; }).join("\\n");'];
        },
    },
    unique_lines: {
        group: 'lines', label: 'Remove duplicates', hint: 'Keep the first copy of each line.', fields: [],
        emit: function () { return ['text = [...new Set(text.split(/\\r?\\n/))].join("\\n");']; },
    },
    keep_lines: {
        group: 'lines', label: 'Keep lines', hint: 'Keep or remove the lines that contain some text.',
        fields: [
            { key: 'mode', label: 'Lines that', kind: 'choice', value: 'contain', options: ['contain', 'do not contain'] },
            { key: 'find', label: 'Text', kind: 'text', value: 'word', required: true },
        ],
        emit: function (values) {
            return emit_lines(['if (' + (values.mode === 'contain' ? '' : '!') + 'line.includes(' + quote(values.find) + ')) {', '    kept.push(line);', '}']);
        },
    },
    prefix_lines: {
        group: 'lines', label: 'Start each line with', hint: 'Add text before every line that is not empty, for example a checkbox.',
        fields: [{ key: 'start', label: 'Text', kind: 'text', value: '- [ ] ' }],
        emit: function (values) { return emit_lines(['if (line.trim()) {', '    kept.push(' + quote(values.start) + ' + line.trim());', '}']); },
    },
    join_lines: {
        group: 'lines', label: 'Join lines', hint: 'Put all lines on one line.',
        fields: [{ key: 'between', label: 'Between lines', kind: 'text', value: ', ' }],
        emit: function (values) { return ['text = text.split(/\\r?\\n/).join(' + quote(values.between) + ');']; },
    },
    stop_empty: {
        group: 'logic', label: 'Stop if empty', hint: 'End here with a message when there is no text.',
        fields: [{ key: 'message', label: 'Message', kind: 'text', value: 'Enter some text first.', inserts: true }],
        emit: function (values) { return ['if (!text.trim()) {', '    return ' + fill(values.message) + ';', '}']; },
    },
    stop_when: {
        group: 'logic', label: 'Stop when', hint: 'End here with a message when the text contains, or does not contain, something.',
        fields: [
            { key: 'mode', label: 'When text', kind: 'choice', value: 'contains', options: ['contains', 'does not contain'] },
            { key: 'find', label: 'Text', kind: 'text', value: 'word', required: true },
            { key: 'message', label: 'Message', kind: 'text', value: 'Stopped.', inserts: true },
        ],
        emit: function (values) {
            return ['if (' + (values.mode === 'contains' ? '' : '!') + 'text.includes(' + quote(values.find) + ')) {', '    return ' + fill(values.message) + ';', '}'];
        },
    },
    choose: {
        group: 'logic', label: 'If it contains', hint: 'Continue with one message when the text contains something and another when it does not.',
        fields: [
            { key: 'find', label: 'Contains', kind: 'text', value: 'word', required: true },
            { key: 'yes', label: 'Then', kind: 'text', value: 'Found it', inserts: true },
            { key: 'no', label: 'Otherwise', kind: 'text', value: 'Not found', inserts: true },
        ],
        emit: function (values) { return ['text = text.includes(' + quote(values.find) + ') ? ' + fill(values.yes) + ' : ' + fill(values.no) + ';']; },
    },
    add_numbers: {
        group: 'logic', label: 'Add up numbers', hint: 'Add together every number in the text.', fields: [],
        emit: function () {
            return ['{', '    let total = 0;', '    for (const number of text.match(/-?\\d+(?:\\.\\d+)?/g) || []) {', '        total += Number(number);',
                '    }', '    text = String(Math.round(total * 1e6) / 1e6);', '}'];
        },
    },
    read_page: {
        group: 'browser', label: 'Read the page', hint: 'Continue with the title, address, selected text or full text of the current tab.',
        fields: [{ key: 'part', label: 'Read', kind: 'choice', value: 'title', options: ['title', 'address', 'selection', 'text'] }],
        emit: function (values) { return ['text = await studio.page(' + quote(values.part) + ');']; },
    },
    hide: {
        group: 'browser', label: 'Hide on the page', hint: 'Hide everything that matches a CSS selector in the current tab until it reloads.',
        fields: [{ key: 'selector', label: 'CSS selector', kind: 'text', value: '.ad, .banner', required: true }],
        emit: function (values) { return ['text = "Hidden: " + await studio.hide(' + quote(values.selector) + ');']; },
    },
    save: {
        group: 'browser', label: 'Save', hint: 'Save the text in this extension\'s collection.', fields: [],
        emit: function () { return ['await studio.append(text);']; },
    },
    saved: {
        group: 'browser', label: 'Get saved items', hint: 'Continue with everything saved so far, one per line.', fields: [],
        emit: function () { return ['text = (await studio.entries()).join("\\n");']; },
    },
    download: {
        group: 'browser', label: 'Download', hint: 'Download the text as a file.', fields: [],
        emit: function () { return ['await studio.download(text);']; },
    },
    web_get: {
        group: 'web', label: 'Get from the web', hint: 'Fetch a web address and continue with its answer. {text} is encoded for you.',
        fields: [{ key: 'url', label: 'Address', kind: 'text', value: 'https://api.github.com/repos/{text}', required: true, inserts: true }],
        emit: function (values) { return ['text = await studio.web(' + fill(values.url, true) + ');']; },
    },
    json_value: {
        group: 'web', label: 'Pick a JSON value', hint: 'Take one value from a JSON answer, such as items.0.name.',
        fields: [{ key: 'path', label: 'Path', kind: 'text', value: 'description', required: true }],
        emit: function (values) {
            return ['{', '    let value = JSON.parse(text);', '    for (const key of ' + quote(values.path.split('.')) + ') {',
                '        value = value === null || value === undefined ? undefined : value[key];', '    }',
                '    text = value === undefined ? "Nothing at ' + '" + ' + quote(values.path) + ' : typeof value === "string" ? value : JSON.stringify(value);', '}'];
        },
    },
};

// Ready-made stacks for common jobs. Each is ordinary blocks that can be edited afterwards.
export const STACKS = {
    words: { label: 'Count words', blocks: [{ type: 'count', what: 'Words' }] },
    clean: { label: 'Clean text', blocks: [{ type: 'stop_empty', message: 'Enter some text first.' }, { type: 'tidy' }] },
    checklist: { label: 'Make a checklist', blocks: [{ type: 'stop_empty', message: 'Enter some lines first.' }, { type: 'prefix_lines', start: '- [ ] ' }] },
    note: { label: 'Save a note', blocks: [{ type: 'stop_empty', message: 'Enter or select text first.' }, { type: 'save' }, { type: 'write', message: 'Saved!' }] },
    cite: {
        label: 'Cite this page',
        blocks: [{ type: 'read_page', part: 'title' }, { type: 'write', message: '{text} ({date})' }],
    },
    links: { label: 'Links on this page', blocks: [{ type: 'read_page', part: 'text' }, { type: 'pick', what: 'Links' }, { type: 'unique_lines' }] },
    lookup: { label: 'Look something up', blocks: [{ type: 'web_get', url: 'https://api.github.com/repos/{text}' }, { type: 'json_value', path: 'description' }] },
};

/*
 * new_block(type) -> a block with its default values
 */
export function new_block(type) {
    const block = { type };
    for (const field of BLOCKS[type].fields) {
        block[field.key] = field.value;
    }
    return block;
}

/*
 * validate_blocks(blocks, path) -> normalized copies, with defaults for omitted fields
 */
export function validate_blocks(blocks, path = 'blocks') {
    if (!Array.isArray(blocks) || blocks.length > MAX_BLOCKS) {
        throw new Error(path + ': use up to ' + MAX_BLOCKS + ' blocks.');
    }
    const out = [];
    for (let i = 0; i < blocks.length; i++) {
        const source = blocks[i];
        const at = path + '[' + i + ']';
        if (!source || typeof source.type !== 'string' || !Object.hasOwn(BLOCKS, source.type)) {
            throw new Error(at + '.type: choose an available block.');
        }
        const block = new_block(source.type);
        for (const field of BLOCKS[source.type].fields) {
            if (source[field.key] !== undefined) {
                block[field.key] = typeof source[field.key] === 'number' ? String(source[field.key]) : source[field.key];
            }
            const value = block[field.key];
            const name = BLOCKS[source.type].label + ' · ' + field.label;
            if (typeof value !== 'string' || value.length > 2000 || (field.required && value === '')) {
                throw new Error(at + '.' + field.key + ': fill in ' + name + ', up to 2,000 characters.');
            }
            if (field.kind === 'number' && !/^[1-9][0-9]{0,5}$/.test(value)) {
                throw new Error(at + '.' + field.key + ': ' + name + ' needs a whole number from 1 to 999999.');
            }
            if (field.kind === 'choice' && !field.options.includes(value)) {
                throw new Error(at + '.' + field.key + ': ' + name + ' must be one of ' + field.options.join(', ') + '.');
            }
        }
        if (block.type === 'web_get' && !block_origins([block]).length) {
            throw new Error(at + '.url: start the address with https:// and a fixed site name.');
        }
        out.push(block);
    }
    return out;
}

/*
 * compile_blocks(blocks) -> the readable action body that runs these blocks in order
 */
export function compile_blocks(blocks) {
    const lines = ['let text = input.text;'];
    const valid = validate_blocks(blocks);
    let last = -1; // the last step that works on separate lines
    for (let i = 0; i < valid.length; i++) {
        if (BLOCKS[valid[i].type].group === 'lines') {
            last = i;
        }
    }
    for (let i = 0; i < valid.length; i++) {
        const block = valid[i];
        lines.push('// ' + BLOCKS[block.type].label);
        for (const line of BLOCKS[block.type].emit(block, i < last)) {
            lines.push(line);
        }
    }
    lines.push('return text;');
    return lines.join('\n');
}

/*
 * blocks_match(blocks, code) -> true while code is exactly what these blocks compile to
 */
export function blocks_match(blocks, code) {
    try {
        return Array.isArray(blocks) && compile_blocks(blocks) === code;
    } catch (error) {
        return false;
    }
}

/*
 * block_origins(blocks) -> the web origins these blocks fetch from
 */
export function block_origins(blocks) {
    const out = [];
    for (const block of blocks || []) {
        if (block.type !== 'web_get' || typeof block.url !== 'string') {
            continue;
        }
        // Placeholders may only stand in the path or query, so the origin is always fixed.
        const match = /^https?:\/\/[^/?#{}\s]+(?=[/?#]|$)/i.exec(block.url);
        if (match) {
            const origin = new URL(match[0]).origin;
            if (!out.includes(origin)) {
                out.push(origin);
            }
        }
    }
    return out;
}

/*
 * describe_blocks() -> the block table as text for an AI prompt
 */
export function describe_blocks() {
    const out = [];
    for (const [type, entry] of Object.entries(BLOCKS)) {
        const fields = [];
        for (const field of entry.fields) {
            fields.push(field.key + ': ' + (field.kind === 'choice' ? field.options.join(' | ') : field.kind));
        }
        out.push('- ' + type + ' { ' + fields.join('; ') + ' } ' + entry.hint);
    }
    return out.join('\n');
}
