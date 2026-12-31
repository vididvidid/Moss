'use strict';

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Script } from 'node:vm';
import { block_origins, BLOCK_GROUPS, BLOCKS, blocks_match, compile_blocks, new_block, STACKS, validate_blocks } from '../src/lib/studio-blocks.js';
import { needed_capabilities } from '../src/lib/studio-capabilities.js';
import { TEMPLATES, template_source } from '../src/lib/studio-templates.js';
import { parse_web_origins, web_request } from '../src/lib/studio-web.js';
import { compile_studio, STARTER, studio_action, validate_studio } from '../src/lib/studio.js';

/*
 * run(blocks, text, studio) -> what a stack returns for some input
 */
function run(blocks, text, studio = {}) {
    const action = new Script(studio_action(compile_blocks(blocks)) + '\nrun_action').runInNewContext({ studio });
    return action({ text });
}

test('Every block has a group, a hint and defaults that compile to valid JavaScript', function () {
    for (const [type, entry] of Object.entries(BLOCKS)) {
        assert.ok(Object.hasOwn(BLOCK_GROUPS, entry.group), type);
        assert.ok(entry.hint.endsWith('.'), type);
        new Script(studio_action(compile_blocks([new_block(type)])));
    }
    for (const entry of Object.values(STACKS)) {
        new Script(studio_action(compile_blocks(entry.blocks)));
    }
});

test('Text, line and logic blocks produce the described result', async function () {
    const cases = [
        [[], 'as is', 'as is'],
        [[{ type: 'tidy' }], '  a \n b  ', 'a b'],
        [[{ type: 'tidy' }, { type: 'sort_lines', order: 'A to Z' }], '  b   c \r\n\n a  ', 'a\nb c'],
        [[{ type: 'change_case', to: 'Title Case' }], 'hello MOSS', 'Hello Moss'],
        [[{ type: 'change_case', to: 'Sentence case' }], 'HI THERE. BYE', 'Hi there. Bye'],
        [[{ type: 'replace', find: 'a.b', with: '$&' }], 'a.b axb', '$& axb'],
        [[{ type: 'tidy' }, { type: 'write', message: '{input}|{text}!' }], ' a ', ' a |a!'],
        [[{ type: 'shorten', limit: 3 }], 'abcdef', 'abc…'],
        [[{ type: 'pick', what: 'Email addresses' }], 'to a@b.co, c@d.org.', 'a@b.co\nc@d.org'],
        [[{ type: 'pick', what: 'Links' }], 'none', ''],
        [[{ type: 'count', what: 'Words' }], '', '0 words'],
        [[{ type: 'count', what: 'Lines' }], 'one', '1 line'],
        [[{ type: 'sort_lines', order: 'Z to A' }, { type: 'unique_lines' }], 'a\nb\na', 'b\na'],
        [[{ type: 'keep_lines', mode: 'do not contain', find: 'x' }], 'ax\nb\nx', 'b'],
        [[{ type: 'prefix_lines', start: '- ' }, { type: 'join_lines', between: '; ' }], 'a\n\nb', '- a; - b'],
        [[{ type: 'stop_empty', message: 'Empty' }, { type: 'write', message: 'never' }], ' ', 'Empty'],
        [[{ type: 'stop_when', mode: 'contains', find: 'no', message: 'Stop' }], 'yes no', 'Stop'],
        [[{ type: 'choose', find: 'a', yes: 'Y {text}', no: 'N' }], 'cat', 'Y cat'],
        [[{ type: 'add_numbers' }], '0.1 and 0.2 and 3', '3.3'],
        [[{ type: 'json_value', path: 'items.0.name' }], '{"items":[{"name":"moss"}]}', 'moss'],
        [[{ type: 'json_value', path: 'a.b' }], '{"a":null}', 'Nothing at a.b'],
    ];
    for (const [blocks, input, expected] of cases) {
        assert.equal(await run(blocks, input), expected, JSON.stringify(blocks));
    }
});

test('Block values are data and can never become code', async function () {
    const hostile = '"); throw new Error("escaped"); ("\u2028\\ ${1} \'';
    assert.equal(await run([{ type: 'write', message: hostile }], ''), hostile);
    assert.equal(await run([{ type: 'replace', find: 'x', with: hostile }], 'x'), hostile);
    assert.throws(function () { validate_blocks([{ type: 'shorten', limit: '1); x(' }]); }, /whole number/);
    assert.throws(function () { validate_blocks([{ type: 'count', what: 'constructor' }]); }, /must be one of/);
    assert.throws(function () { validate_blocks([{ type: 'toString' }]); }, /available block/);
    assert.throws(function () { validate_blocks([{ type: 'web_get', url: 'https://{text}/' }]); }, /fixed site name/);
    assert.throws(function () { validate_blocks([{ type: 'web_get', url: 'https://a.{text}.com/' }]); }, /fixed site name/);
});

test('A web block encodes its input and names its only origin', async function () {
    const asked = [];
    const blocks = [{ type: 'web_get', url: 'https://api.example.com/find?q={text}' }];
    const studio = { web: async function (url) { asked.push(url); return 'ok'; } };
    assert.equal(await run(blocks, 'a&b=/c', studio), 'ok');
    assert.deepEqual(asked, ['https://api.example.com/find?q=a%26b%3D%2Fc']);
    assert.deepEqual(block_origins(blocks), ['https://api.example.com']);
});

test('Hand-edited code is recognised and never replaced by its old blocks', function () {
    const spec = validate_studio(STARTER);
    assert.equal(blocks_match(spec.blocks, spec.code), true);
    const edited = validate_studio({ ...spec, code: 'return "mine";' });
    assert.equal(edited.code, 'return "mine";');
    assert.equal(blocks_match(edited.blocks, edited.code), false);
    assert.match(JSON.stringify(compile_studio(edited).files), /mine/);
});

test('Every starter builds and only block starters carry blocks', function () {
    for (const id of Object.keys(TEMPLATES)) {
        const spec = template_source(id, STARTER);
        compile_studio(spec);
        assert.equal(spec.blocks === undefined || blocks_match(spec.blocks, spec.code), true, id);
    }
    assert.equal(template_source('lines', STARTER).blocks, undefined);
});

test('Page and web access is packaged only for projects that use it', function () {
    const page = compile_studio(template_source('page_links', STARTER));
    assert.deepEqual(page.manifest.permissions, ['activeTab', 'scripting']);
    assert.equal(page.manifest.host_permissions, undefined);
    const web = compile_studio(template_source('web_lookup', STARTER));
    assert.deepEqual(web.manifest.host_permissions, ['https://api.github.com/*']);
    assert.equal((web.manifest.permissions || []).includes('scripting'), false);
    for (const [built, present, absent] of [[page, 'read_page', 'web_request'], [web, 'web_request', 'read_page']]) {
        const text = JSON.stringify(built.files);
        assert.ok(text.includes('function ' + present));
        assert.equal(text.includes('function ' + absent), false);
        for (const file of built.files) {
            if (file.path.endsWith('.js')) {
                new Script(file.content);
            }
        }
    }
    assert.throws(function () {
        compile_studio({ ...template_source('page_links', STARTER), places: ['panel'] });
    }, /Use the current page/);
    assert.deepEqual(needed_capabilities(['await studio.append(x); studio.web(y)', 'studio.unknown()']), ['collection', 'web']);
});

test('An exported web action reaches its worker and refuses other sites', async function (t) {
    const files = compile_studio(template_source('web_lookup', STARTER)).files;
    let source = '';
    for (const file of files) {
        if (file.path === 'worker.js') {
            source = file.content;
        }
    }
    const asked = [];
    const context = {
        URL, AbortSignal, crypto, console,
        fetch: async function (url, options) {
            asked.push([url, options.credentials]);
            return { ok: true, status: 200, text: async function () { return 'answer'; } };
        },
        chrome: { runtime: { onMessage: { addListener: function () {} } }, sidePanel: { setPanelBehavior: async function () {} } },
    };
    const request = new Script(source + '\nstudio_request').runInNewContext(context);
    assert.equal(await request('web', 'https://api.github.com/repos/nodejs/node'), 'answer');
    assert.deepEqual(asked, [['https://api.github.com/repos/nodejs/node', 'omit']]);
    await assert.rejects(request('web', 'https://evil.example/'), /Add https:\/\/evil\.example/);
    await assert.rejects(request('page', 'title'), /Enable the capability/);
    t.mock.method(globalThis, 'fetch', async function () { throw new Error('offline'); });
    await assert.rejects(web_request(['https://a.example'], 'https://a.example/x'), /Could not reach a\.example/);
});

test('Web origins must be exact secure sites', function () {
    assert.deepEqual(parse_web_origins('https://a.example/path, https://a.example\nhttp://localhost:3000'), ['https://a.example', 'http://localhost:3000']);
    for (const bad of ['', 'http://a.example', 'https://*.example', 'https://user:pw@a.example', 'file:///etc', 'nonsense']) {
        assert.throws(function () { parse_web_origins(bad); }, /Sites to fetch from/, bad);
    }
});
