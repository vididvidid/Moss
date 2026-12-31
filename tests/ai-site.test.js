'use strict';
import test from 'node:test';
import assert from 'node:assert/strict';
import { check_source, export_only, recipe_code, site_access, site_address, site_code } from '../src/lib/ai-site.js';
import { build_code_proposal, code_prompt, parse_reply, system_prompt } from '../src/lib/ai-studio.js';
import { plan } from '../src/lib/bundler.js';
import { parse_meta } from '../src/lib/meta.js';
import { RECIPES } from '../src/lib/site-recipes.js';

/*
 * problems(code, target) -> errors Moss finds when it plans the code
 */
async function problems(code, target) {
    const script = { id: 'x', code, options: {} };
    const result = await plan(script, { sources: {}, settings: {}, target });
    return result.errors;
}

test('An AI answer for a website becomes a working code extension', async function () {
    const reply = parse_reply('```json\n' + JSON.stringify({
        summary: 'Makes Codeforces dark.',
        website: { name: 'Dark\n// @grant chrome.cookies', sites: ['codeforces.com'], early: true, css: 'body { background: #111 !important }' },
    }) + '\n```');
    const proposal = build_code_proposal(reply, '');
    const meta = parse_meta(proposal.code).meta;
    assert.deepEqual(meta.match, ['*://*.codeforces.com/*']);
    assert.equal(meta.run_at, 'document_start');
    // A name cannot smuggle in another header line.
    assert.deepEqual(meta.grant, []);
    assert.match(proposal.code, /GM_addStyle\(css\);/);
    assert.deepEqual(proposal.access, ['Read and change codeforces.com']);
    assert.equal(site_address(proposal.code), 'https://codeforces.com/');
    assert.deepEqual(await problems(proposal.code, 'moss'), []);
});

test('Access comes from what the code calls', function () {
    const code = site_code({ name: 'A', sites: ['example.com'], code: 'moss.chrome.history.search({}); GM_xmlhttpRequest({});', connect: ['api.example.com'] });
    assert.deepEqual(parse_meta(code).meta.grant, ['GM_xmlhttpRequest', 'chrome.history']);
    assert.ok(site_access(code).includes('Contact api.example.com'));
    assert.throws(function () { site_code({ sites: ['example.com'], code: 'moss.chrome.debugger.attach()' }); }, /not available/);
    assert.throws(function () { site_code({ sites: ['not a site'], code: '1' }); }, /not a website/);
    assert.throws(function () { site_code({ sites: ['example.com'], code: '// ==Moss==' }); }, /leave the header out/);
    assert.throws(function () { site_code({ sites: ['example.com'], uses: ['other/module'], code: '1' }); }, /not a built-in module/);
});

test('Styles cannot break out of the text they are kept in', function () {
    const code = site_code({ sites: ['example.com'], css: 'a::before { content: "\\201C `${1}`" }' });
    const body = code.slice(code.indexOf('const css'), code.indexOf('GM_addStyle'));
    assert.equal(new Function(body + 'return css.trim();')(), 'a::before { content: "\\201C `${1}`" }');
});

test('Changes to existing code keep its websites and where updates come from', function () {
    const before = '// ==Moss==\n// name: A\n// match: *://*.example.com/*\n// updateURL: https://example.com/a.js\n// ==/Moss==\n\nrun();\n';
    assert.equal(check_source(before.replace('run()', 'stop()'), before).includes('stop()'), true);
    assert.throws(function () { check_source(before.replace('example.com/a.js', 'evil.example/a.js'), before); }, /do not change the update/);
    assert.throws(function () { check_source(before.replace(/\/\/ match.*\n/, ''), before); }, /keep the websites/);
    assert.match(code_prompt('Make it blue', before), /Make it blue[\s\S]*run\(\)/);
    assert.throws(function () { build_code_proposal({ website: { css: 'a{}' } }, before); }, /complete changed code/);
});

for (const id of Object.keys(RECIPES)) {
    test('Ready-made website extension is complete: ' + id, async function () {
        const code = recipe_code(id, '');
        const own_site = RECIPES[id].website.sites;
        const meta = parse_meta(code);
        assert.deepEqual(meta.errors, []);
        new Function('return async function () {' + code + '}'); // throws on a syntax error
        assert.ok(RECIPES[id].title && RECIPES[id].note && RECIPES[id].icon);
        const chosen = parse_meta(recipe_code(id, 'https://shop.example')).meta;
        if (own_site && (own_site.length === 0 || own_site[0] === 'all websites')) {
            assert.deepEqual(chosen.match, ['*://*.shop.example/*']);
        } else {
            assert.deepEqual(chosen.match, meta.meta.match);
        }
        assert.ok(site_access(code).length > 0);
    });
}

test('A pasted address covers the pages under it', function () {
    assert.deepEqual(parse_meta(recipe_code('sheet_summary', '')).meta.match, ['https://docs.google.com/spreadsheets/*']);
    assert.deepEqual(parse_meta(site_code({ sites: ['https://example.com/'], css: 'a{}' })).meta.match, ['https://example.com/*']);
});

test('The sheet helper reads quoted cells, skips empty columns and adds up numbers', function () {
    const code = RECIPES.sheet_summary.website.code;
    const helpers = code.slice(0, code.indexOf('const text = document'));
    const { read_csv, summary } = new Function(helpers + 'return { read_csv, summary };')();
    const rows = read_csv('"Item","Price, net",""\n"A ""big"" one","1,200",""\n"B","$300",""');
    assert.deepEqual(rows[1], ['A "big" one', '1,200', '']);
    assert.equal(summary(rows), '2 rows, 2 columns\nPrice, net: total 1500, average 750');
});

test('A proxy works only as an export, because Moss could not undo it', async function () {
    const code = recipe_code('proxy_switch', '');
    assert.equal(export_only(code), true);
    assert.equal(export_only(recipe_code('dark_site', '')), false);
    assert.match((await problems(code, 'moss')).join(), /3 Export/);
    assert.deepEqual(await problems(code, 'export'), []);
});

test('The AI is told to change the website itself', function () {
    const prompt = system_prompt();
    assert.match(prompt, /dark mode/);
    assert.match(prompt, /"website"/);
    assert.match(prompt, /only way to change how a website looks/);
});
