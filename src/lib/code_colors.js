'use strict';
/*
 * The colours in an extension's design, so that people can change them without reading code.
 */

// A declaration's value. A name such as "#add {" looks like a colour but is not in one.
const VALUES = /:[^;{}]*(?=[;}])/g;
const HEX = /#(?:[0-9a-f]{6}|[0-9a-f]{3})(?![0-9a-z_-])/gi;

/*
 * long_hex(color) -> "#rrggbb" in small letters, for "#rgb" too
 */
function long_hex(color) {
    const text = color.toLowerCase();
    return text.length === 7 ? text : '#' + text[1] + text[1] + text[2] + text[2] + text[3] + text[3];
}

/*
 * colors_in(code) -> the colours of its design, the most used first
 */
export function colors_in(code) {
    const counts = new Map();
    for (const [value] of code.matchAll(VALUES)) {
        for (const [color] of value.matchAll(HEX)) {
            const name = long_hex(color);
            counts.set(name, (counts.get(name) || 0) + 1);
        }
    }
    const list = [...counts.entries()];
    list.sort(function (a, b) { return b[1] - a[1]; });
    const out = [];
    for (const [name] of list) {
        out.push(name);
    }
    return out;
}

/*
 * swap_color(code, from, to) -> the code with one colour replaced everywhere
 */
export function swap_color(code, from, to) {
    return code.replace(VALUES, function (value) {
        return value.replace(HEX, function (color) { return long_hex(color) === from ? to : color; });
    });
}
