'use strict';
/*
 * Changes that stay on one part: what is written into the code, what is refused, and that projects
 * from before keep the code they had. What happens on a page is in tools/targets-smoke.mjs.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { export_extension } from '../src/lib/exporter.js';
import { page_parts, verdict } from '../src/lib/live_check.js';
import { blocks_problem, is_sure, is_weak, new_blocks, new_reading, put_blocks, read_blocks, reading_of, stops_cleanly, to_do } from '../src/lib/page_blocks.js';
import { check_reading, SIZES } from '../src/lib/reading_preset.js';
import { article_here, helper_code } from '../src/lib/sure_part.js';
import { ARTICLE_SIZES } from '../personal/recipe.js';

const SURE = { selector: '#news', name: 'Box', how: 'id', mark: '0a1b2c3d' };
const OLD = { selector: 'section:nth-of-type(2)', name: 'Box', one: 'section:nth-of-type(2)', all: 'section', count: 2 };
const SOURCES = {
    text: async function () { return ''; }, binary: async function () { return new Uint8Array(1); },
    module: async function () { return 'module.exports = function () {};'; },
};

/*
 * hiding(part, more) -> the code of blocks that hide this part
 */
function hiding(part, more = {}) {
    return put_blocks(new_blocks('example.com'), [{ type: 'open', steps: [{ type: 'hide', part, ...more }] }]);
}

test('a part that can be told apart is checked while the extension runs', function () {
    const code = hiding(SURE);
    assert.ok(is_sure(SURE) && code.includes('keep_hidden("#news", "0a1b2c3d");') && code.includes('function part_mark('));
    assert.ok(!code.includes('#news { display'), 'the selector alone never hides anything');
    assert.equal(read_blocks(code).by_hand, false);
    assert.equal(blocks_problem(code), '');
    assert.deepEqual(page_parts(code), { selectors: [], styles: [], made: [], sure: [{ selector: '#news', mark: '0a1b2c3d', name: 'data-moss-hidden-0a1b2c3d' }] });
});

test('a part that cannot be told apart is not written down or exported', async function () {
    for (const change of [{ how: 'place' }, { mark: '' }, { mark: 'xyz' }, { how: 'later' }, { how: undefined }, { mark: undefined }]) {
        const part = { ...SURE, ...change };
        const code = hiding(part);
        assert.ok(is_weak(part), JSON.stringify(change));
        assert.ok(!/keep_hidden\(|display: none/.test(code), JSON.stringify(change));
        assert.match(to_do(read_blocks(code).stacks), /Pick another/);
        await assert.rejects(export_extension({ id: 'a', code, options: {} }, { sources: SOURCES }), /cannot be sure/);
    }
});

test('a project from before keeps its code exactly', async function () {
    const code = hiding(OLD);
    assert.ok(code.includes('GM_addStyle("section:nth-of-type(2) { display: none !important; }");'));
    assert.ok(!code.includes('Helpers from Moss') && !is_weak(OLD));
    assert.deepEqual(read_blocks(code).by_hand, false);
    await export_extension({ id: 'a', code, options: {} }, { sources: SOURCES });
});

test('an export cannot leave the check out', async function () {
    const code = hiding(SURE);
    const exported = await export_extension({ id: 'a', code, options: {} }, { sources: SOURCES });
    let content = '';
    for (const file of exported.files) {
        content += file.path === 'content.js' ? file.content : '';
    }
    assert.ok(content.includes('function keep_hidden('));
    for (const broken of [code.replace('if (found.length !== 1)', 'if (false)'), code.replace('keep_hidden("#news", "0a1b2c3d");', 'GM_addStyle("#news { display: none }");')]) {
        assert.notEqual(broken, code);
        await assert.rejects(export_extension({ id: 'a', code: broken, options: {} }, { sources: SOURCES }), /changed by hand/);
    }
});

test('a step that is left off is kept and does nothing', function () {
    const code = hiding(SURE, { off: true });
    assert.ok(!code.includes('keep_hidden('));
    assert.equal(read_blocks(code).stacks[0].steps[0].off, true);
    assert.equal(read_blocks(code).by_hand, false);
    assert.equal(to_do(read_blocks(code).stacks), '');
});

test('only blocks that take their change back stop without loading the page again', function () {
    assert.equal(stops_cleanly(hiding(SURE)), true);
    assert.equal(stops_cleanly(hiding(OLD)), false);
    assert.equal(stops_cleanly(hiding(SURE) + '\nalert(1);'), false);
    assert.equal(stops_cleanly('document.title = "x";'), false);
});

test('each reason to wait is told apart, and none of them is a success', function () {
    const outcome = { started: true, errors: [], looked_for: 0, missing: [], kept: [], unsure: [], host: 'example.com' };
    const said = new Set();
    for (const reason of ['missing', 'several', 'changed', 'layout']) {
        const result = verdict({ ...outcome, unsure: [reason] });
        assert.equal(result.kind, 'unsure');
        said.add(result.text);
    }
    assert.equal(said.size, 4);
    assert.match(verdict({ ...outcome, kept: ['0a1b2c3d'] }).text, /What you picked is hidden/);
    assert.match(verdict({ ...outcome, kept: ['article'] }).text, /article text is changed/);
    assert.match(verdict({ ...outcome, looked_for: 1 }).text, /Check that the right part/);
});

test('the reading preset takes its own values and nothing else', function () {
    const preset = { version: 1, host: 'www.reader.test', size: 22 };
    for (const size of SIZES) {
        const code = new_reading({ ...preset, size });
        assert.match(code, /^\/\/ match:\s+https:\/\/www\.reader\.test\/\*$/m);
        assert.ok(code.includes('> p { font-size: ' + size + 'px !important; }') && !code.includes('zoom'));
        assert.deepEqual(reading_of(code), { ...preset, size });
    }
    const wrong = [null, [], {}, { version: 2 }, { version: '1' }, { size: 23 }, { size: '22' }, { size: undefined }, { host: 'http://www.reader.test' }, { host: 'www.reader.test/a' }, { host: '*' }, { host: 7 }, { code: 'x' }];
    for (const change of wrong) {
        const given = change === null || Array.isArray(change) || Object.keys(change).length === 0 ? change : { ...preset, ...change };
        assert.throws(function () { check_reading(given); }, undefined, JSON.stringify(change));
        assert.throws(function () { new_reading(given); });
    }
    assert.equal(reading_of(hiding(SURE)), null);
    assert.equal(reading_of(new_reading(preset).replace('https://www.reader.test/*', '*://*/*')), null, 'a wider match is not the preset');
});

test('Moss Personal finds an article by the same rule', function () {
    const own = readFileSync(new URL('../personal/target.js', import.meta.url), 'utf8').replace(/^ {4}/gm, '');
    assert.ok(own.includes(article_here.toString()), 'personal/target.js and sure_part.js agree');
    assert.deepEqual(ARTICLE_SIZES, SIZES);
    assert.ok(!helper_code(['keep_while', 'article_here', 'keep_article']).includes('GM_addStyle'), 'the website can use it without Moss');
});
