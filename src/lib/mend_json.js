'use strict';
/*
 * Reads JSON that was copied out of a chat. Chat websites show an answer as formatted text, and
 * copying it puts signs in: \* for *, \\" for \", &#x20; for a space, links around addresses,
 * a backslash at the end of a line. People cannot be asked to find those, so this does.
 */

/*
 * plain_signs(text) -> the text without what formatting adds around words
 */
function plain_signs(text) {
    return text.replace(/&#x20;|&#32;|&nbsp;|[\u00a0\u202f]/g, ' ')
        .replace(/[\u200b\u200c\u200d\u2060\ufeff]/g, '')
        .replace(/\[([^\]\s"]+)\]\((?:https?|mailto):[^)\s"]*\)/g, function (found, words) {
            return found.includes(words.replace(/^https?:\/\//, '')) && words.includes('.') ? words : found;
        });
}

/*
 * ends_here(text, at) -> true when a quote mark just before `at` closes its text: what follows is
 * the next part of the JSON, and not more of a sentence or of code
 */
function ends_here(text, at) {
    return /^[\s\\]*(?::|\}|,[\s\\]*["{[\d\-tfn]|\][\s\\]*(?:[,}\]]|$)|$)/.test(text.slice(at, at + 200));
}

/*
 * rebuild(text, doubled, loose) -> valid JSON, as far as it can be told
 *   doubled: \\" means \", because the chat put a backslash before the backslash
 *   loose: a quote mark that closes nothing belongs to the text
 */
function rebuild(text, doubled, loose) {
    let out = '';
    let inside = false;
    for (let i = 0; i < text.length; i++) {
        const sign = text[i];
        const next = text[i + 1];
        if (!inside) {
            inside = sign === '"';
            out += sign === '\\' ? '' : sign; // outside a text a backslash means nothing
        } else if (sign === '"') {
            inside = loose && !ends_here(text, i + 1);
            out += inside ? '\\"' : '"';
        } else if (sign === '\n' || sign === '\t') {
            out += sign === '\n' ? '\\n' : '\\t';
        } else if (sign !== '\\') {
            out += sign < ' ' ? '' : sign;
        } else if (doubled && next === '\\' && text[i + 2] === '"') {
            out += '\\"';
            i += 2;
        } else if (next !== undefined && '"\\/bfnrt'.includes(next)) {
            out += sign + next;
            i++;
        } else if (/^u[0-9a-fA-F]{4}/.test(text.slice(i + 1, i + 6))) {
            out += sign;
        }
        // Any other backslash came from the formatting.
    }
    return out;
}

/*
 * read_json(text) -> the value. Each try mends a little more than the one before, so an answer is
 * never changed more than it needs. Throws the first error when nothing helps.
 */
export function read_json(text) {
    let first;
    try {
        return JSON.parse(text);
    } catch (error) {
        first = error;
    }
    const plain = plain_signs(text);
    for (const [doubled, loose] of [[false, false], [true, false], [false, true], [true, true]]) {
        try {
            return JSON.parse(rebuild(plain, doubled, loose));
        } catch (error) {
            // try the next way
        }
    }
    throw first;
}
