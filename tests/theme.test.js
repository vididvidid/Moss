'use strict';

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { apply_theme, effective_theme, next_theme, normalize_theme } from '../src/lib/theme.js';

test('normalize_theme and effective_theme resolve auto, light, and dark', function () {
    assert.equal(normalize_theme('light'), 'light');
    assert.equal(normalize_theme('dark'), 'dark');
    assert.equal(normalize_theme('auto'), 'auto');
    assert.equal(normalize_theme('unexpected'), 'auto');
    assert.equal(effective_theme('light'), 'light');
    assert.equal(effective_theme('dark'), 'dark');
    assert.equal(next_theme('light'), 'dark');
    assert.equal(next_theme('dark'), 'light');
});

test('apply_theme updates documentElement.dataset.theme and localStorage when present', function () {
    const prev_doc = globalThis.document;
    const prev_ls = globalThis.localStorage;
    const stored = {};
    globalThis.document = { documentElement: { dataset: {} } };
    globalThis.localStorage = {
        setItem: function (k, v) { stored[k] = v; },
        getItem: function (k) { return stored[k] || null; },
    };
    try {
        assert.equal(apply_theme('dark'), 'dark');
        assert.equal(globalThis.document.documentElement.dataset.theme, 'dark');
        assert.equal(stored.moss_theme, 'dark');
        assert.equal(apply_theme('light'), 'light');
        assert.equal(globalThis.document.documentElement.dataset.theme, 'light');
        assert.equal(stored.moss_theme, 'light');
    } finally {
        globalThis.document = prev_doc;
        globalThis.localStorage = prev_ls;
    }
});

test('Moss brand assets (SVG, PNGs, and offline woff2 fonts) are present and valid', function () {
    const svg = readFileSync(new URL('../icons/moss.svg', import.meta.url), 'utf8');
    assert.match(svg, /#0E3B2C/);
    assert.match(svg, /#3DB46D/);
    for (const file of ['icon16.png', 'icon48.png', 'icon128.png']) {
        const png = readFileSync(new URL(`../icons/${file}`, import.meta.url));
        assert.equal(png.slice(0, 4).toString('hex'), '89504e47');
    }
    for (const font of ['Nunito-Latin.woff2', 'Nunito-LatinExt.woff2', 'JetBrainsMono-Latin.woff2']) {
        const buf = readFileSync(new URL(`../src/fonts/${font}`, import.meta.url));
        assert.equal(buf.slice(0, 4).toString('ascii'), 'wOF2');
    }
});
