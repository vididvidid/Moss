'use strict';
/*
 * The values an extension lets people change, shown as plain fields: constants in capitals at the
 * start of a line, such as
 *     const HOST = 'proxy.example.com'; // Your server
 * The note behind it explains the field. Colours have swatches of their own (code_colors.js).
 */
const LINE = /^(const ([A-Z][A-Z0-9_]*) = )('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|-?\d+(?:\.\d+)?|true|false)(;[ \t]*(?:\/\/[ \t]*(.*))?)$/gm;
const COLOR = /^#[0-9a-f]{3,8}$/i;

/*
 * plain(written) -> the value of a literal as it stands in the code
 */
function plain(written) {
    if (written === 'true' || written === 'false') {
        return written === 'true';
    }
    if (written[0] === '\'' || written[0] === '"') {
        return written.slice(1, -1).replace(/\\n/g, '\n').replace(/\\(.)/g, '$1');
    }
    return Number(written);
}

/*
 * values_in(code) -> [{ name, label, note, value }] in the order of the code; value is a string, a
 * number or a boolean
 */
export function values_in(code) {
    const out = [];
    for (const [, , name, written, , note] of code.matchAll(LINE)) {
        const value = plain(written);
        if (!(typeof value === 'string' && COLOR.test(value))) {
            const words = name.toLowerCase().replace(/_/g, ' ');
            out.push({ name, label: words[0].toUpperCase() + words.slice(1), note: (note || '').trim(), value });
        }
    }
    return out;
}

/*
 * change_value(code, name, value) -> the code with that constant set to a value of the same kind
 */
export function change_value(code, name, value) {
    return code.replace(LINE, function (line, start, found, written, end) {
        if (found !== name) {
            return line;
        }
        const now = typeof value === 'string' ? '\'' + value.replace(/[\\']/g, '\\$&').replace(/\n/g, '\\n') + '\'' : String(value);
        return start + now + end;
    });
}
