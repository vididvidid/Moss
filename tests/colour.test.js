'use strict';

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const PAIRS = [['fg', 'bg'], ['fg', 'bg-2'], ['muted', 'bg'], ['muted', 'bg-2'], ['accent', 'bg'], ['accent', 'bg-2'], ['accent', 'accent-soft'], ['accent-fg', 'accent-fill'], ['danger', 'bg'], ['danger', 'bg-2']];

/*
 * tokens(css) -> { name: '#rrggbb' } of the colours declared in it
 */
function tokens(css) {
    const out = {};
    for (const [, name, value] of css.matchAll(/--([a-z0-9-]+): (#[0-9a-f]{6})/g)) {
        out[name] = value;
    }
    return out;
}

/*
 * brightness(hex) -> relative luminance as WCAG defines it
 */
function brightness(hex) {
    const share = [0.2126, 0.7152, 0.0722];
    let sum = 0;
    for (let i = 0; i < 3; i++) {
        const value = parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16) / 255;
        sum += share[i] * (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    }
    return sum;
}

/*
 * check_pairs(place, colours) -> fails when text would be hard to read
 */
function check_pairs(place, colours) {
    for (const [text, under] of PAIRS) {
        const a = brightness(colours[text]);
        const b = brightness(colours[under]);
        const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        assert.ok(ratio >= 4.5, `${place}: ${text} on ${under} is only ${ratio.toFixed(2)} to 1`);
    }
}

test('every text colour is readable in light, in dark and on the green band', async function () {
    const css = await readFile(new URL('../src/ui-tokens.css', import.meta.url), 'utf8');
    const motion = await readFile(new URL('../src/motion.css', import.meta.url), 'utf8');
    const at = css.indexOf('@media (prefers-color-scheme: dark)');
    const chosen = css.indexOf(':root[data-theme="dark"]');
    check_pairs('light', tokens(css.slice(0, at)));
    check_pairs('dark', tokens(css.slice(at, chosen)));
    assert.deepEqual(tokens(css.slice(at, chosen)), tokens(css.slice(chosen)), 'both ways into dark mode look the same');
    const start = motion.indexOf('body > header, .home-head');
    const band = tokens(motion.slice(start, motion.indexOf('}', start)));
    band.bg = tokens(motion).band;
    check_pairs('band', band);
});
