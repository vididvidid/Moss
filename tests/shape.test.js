'use strict';

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const FILES = ['ui-tokens', 'motion', 'app-library', 'workspace/workspace', 'dashboard/home', 'popup/list', 'studio/header', 'studio/studio', 'studio/ai', 'studio/detail', 'studio/live', 'studio/script'];
const GAPS = ['0', '4', '8', '12', '16', '24', '32', '48'];
const TEXT = ['11', '13', '14', '16', '20', '28', '40'];   // 11 is for ticks and letters inside small icons

/*
 * numbers_in(css, pattern) -> every number of pixels in the declarations that match
 */
function numbers_in(css, pattern) {
    const out = [];
    for (const [, value] of css.matchAll(pattern)) {
        for (const [, size] of value.matchAll(/([\d.]+)px/g)) {
            out.push(size);
        }
    }
    return out;
}

test('Moss pages keep to one scale of gaps, text sizes and corners', async function () {
    for (const file of FILES) {
        const css = await readFile(new URL(`../src/${file}.css`, import.meta.url), 'utf8');
        for (const size of numbers_in(css, /[\s{;](?:row-|column-)?gap:([^;}]+)/g)) {
            assert.ok(GAPS.includes(size), `${file}.css: a gap of ${size}px is not on the scale`);
        }
        for (const size of numbers_in(css, /font-size:([^;}]+)/g)) {
            assert.ok(TEXT.includes(size), `${file}.css: text of ${size}px is not on the scale`);
        }
        for (const size of numbers_in(css, /border-radius:([^;}]+)/g)) {
            assert.ok(Number(size) <= 8 || size === '20' || size === '48', `${file}.css: use --r-sm, --r-md, --r-lg or --r-full instead of ${size}px`);
        }
    }
});
