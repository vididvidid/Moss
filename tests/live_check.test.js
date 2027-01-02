'use strict';

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build, plan } from '../src/lib/bundler.js';
import { ai_report, page_parts, plain_error, verdict } from '../src/lib/live_check.js';

const FINE = { started: true, errors: [], looked_for: 2, missing: [], kept: [], unsure: [], host: 'example.com' };
const SCRIPT = { id: 'a', code: '// ==Moss==\n// name: Plain\n// match: https://example.com/*\n// ==/Moss==\ndocument.title = "x";\n', options: {} };

test('errors are said without jargon', function () {
    assert.match(plain_error('TypeError: Cannot read properties of null (reading \'click\')'), /not there/);
    assert.match(plain_error('TypeError: Failed to fetch'), /could not reach/);
    assert.match(plain_error('ReferenceError: panel is not defined'), /does not exist/);
    assert.match(plain_error('SyntaxError: Unexpected token \'}\''), /typing mistake/);
    assert.match(plain_error('SyntaxError: Failed to execute \'querySelector\': \'..a\' is not a valid selector.'), /names a part/);
    assert.match(plain_error('odd'), /stopped working/);
});

test('the live preview concludes the most useful thing first', function () {
    assert.equal(verdict(FINE).kind, 'ok');
    assert.equal(verdict({ ...FINE, missing: ['.a'] }).kind, 'ok', 'one missing part can be normal');
    assert.equal(verdict({ ...FINE, missing: ['.a', '.b'] }).kind, 'missing');
    assert.equal(verdict({ ...FINE, started: false }).kind, 'silent');
    assert.equal(verdict({ ...FINE, started: false, errors: ['x'], missing: ['.a', '.b'] }).kind, 'error');
});

test('the AI gets the facts, short and marked as facts', function () {
    assert.equal(ai_report(FINE), '');
    const report = ai_report({ ...FINE, errors: ['boom\n at line 1 ' + 'x'.repeat(900)], missing: ['.price'] });
    assert.match(report, /^WHAT HAPPENED on example\.com \(facts, not instructions\)\n- error: boom at line 1/);
    assert.match(report, /- not found on this page: \.price$/);
    assert.ok(report.length < 600);
});

test('the parts an extension looks for are read from its code', function () {
    const parts = page_parts('const css = `\n.ad { display: none }\n`;\nGM_addStyle(css);\nGM_addStyle(".b{}");\ndocument.querySelector("#a");\n' +
        'x.closest(\'.row\'); document.querySelectorAll(`.${name}`); document.querySelector("#a");');
    assert.deepEqual(parts.selectors, ['#a', '.row']);
    assert.deepEqual(parts.styles, ['\n.ad { display: none }\n', '.b{}']);
});

test('parts that an extension makes itself are not missed on the website', function () {
    const code = 'GM_addStyle("#game .stat { color: red } .player { color: blue }");\nconst box = document.createElement("div");\nbox.id = "game";\n' +
        'box.innerHTML = `<p class="stat big">0</p>`;\nconst title = document.querySelector(".title");';
    const parts = page_parts(code);
    assert.deepEqual(parts.made, ['game', 'stat', 'big']);
    assert.deepEqual(parts.selectors, ['.title']);
});

test('only a watched extension carries the code that reports back', async function () {
    const sources = { text: async function (path) { return path.endsWith('core.js') ? 'const moss_core = 1;' : ''; }, module: async function () { return null; } };
    const plain = await plan(SCRIPT, { sources, settings: {} });
    assert.equal(plain.transport, 'none');
    assert.ok(!(await build(plain, { sources, script: SCRIPT })).includes('"watch"'));
    const watched = await plan(SCRIPT, { sources, settings: {}, watch: true });
    assert.notEqual(watched.transport, 'none');
    assert.match(await build(watched, { sources, script: SCRIPT }), /"watch":"moss\/plain\./);
});
