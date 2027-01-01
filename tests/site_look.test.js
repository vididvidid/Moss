'use strict';

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build_code_proposal, parse_reply } from '../src/lib/ai-studio.js';
import { colors_in, swap_color } from '../src/lib/code_colors.js';
import { look_only, still_page } from '../src/lib/site_snapshot.js';

const GOOD = {
    summary: 'Red',
    source: '// ==Moss==\n// name: Red\n// match: *://*.music.youtube.com/*\n// ==/Moss==\n\nconst css = `\n/* Glow. */\n[role=\'button\']:hover { color: #f00 !important }\n`;\nGM_addStyle(css); // "quoted" \\d\n',
};

/*
 * copied(reply) -> how a chat website's copy of that answer arrives
 */
function copied(reply) {
    return JSON.stringify(reply).replaceAll('*', '\\*').replaceAll('`', '\\`').replaceAll(']:', ']\\:') + '&#x20;';
}

test('an answer copied from a chat is mended', function () {
    const text = copied(GOOD);
    assert.throws(function () { JSON.parse(text.slice(0, text.lastIndexOf('}') + 1)); }, /JSON/);
    assert.deepEqual(parse_reply(text), GOOD);
    assert.match(build_code_proposal(parse_reply(text), GOOD.source).access[0], /music\.youtube\.com/);
    assert.deepEqual(parse_reply('{"website":{"css":"a {\n\tb: c;\n}"}}').website.css, 'a {\n\tb: c;\n}', 'real line breaks');
    assert.deepEqual(parse_reply(JSON.stringify(GOOD)), GOOD, 'a good answer stays as it is');
});

test('a design shown before it is accepted cannot contact anyone', function () {
    const css = look_only('@import url("https://a.example/x.css"); a { background: #fff url(https://a.example/b.png); color: red }');
    assert.ok(!css.includes('a.example'));
    assert.match(css, /color: red/);
});

test('the still copy has the address of the website and may not run anything', function () {
    const html = still_page({ html: '<html lang="en"><head><title>$& x</title></head><body>x</body></html>', base: 'https://a.example/?b="c&d', width: 1 });
    assert.match(html, /^<!doctype html><html lang="en"><head><meta http-equiv="Content-Security-Policy" content="script-src 'none'/);
    assert.ok(html.includes('<base href="https://a.example/?b=&quot;c&amp;d">'));
    assert.ok(html.includes('<title>$& x</title>'));
});

test('colours are found in a design and changed everywhere', function () {
    const code = '#add { color: #ABC; background: #aabbcc !important }\n#facade .b { border: 1px solid #190306 }\na:hover #bed { color: #12345678 }';
    assert.deepEqual(colors_in(code), ['#aabbcc', '#190306']);
    assert.equal(swap_color(code, '#aabbcc', '#000000'),
        '#add { color: #000000; background: #000000 !important }\n#facade .b { border: 1px solid #190306 }\na:hover #bed { color: #12345678 }');
});
