'use strict';

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { request as http_request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ask, base_url, CONNECTIONS, load_key, reply_text, save_connection } from '../src/lib/ai-providers.js';
import { build_proposal, parse_reply, system_prompt, user_prompt } from '../src/lib/ai-studio.js';
import { BLOCKS } from '../src/lib/studio-blocks.js';
import { access_items } from '../src/lib/studio-access.js';
import { template_source } from '../src/lib/studio-templates.js';
import { PLACES, RECORDER_STARTER, STARTER, validate_studio } from '../src/lib/studio.js';
import { create_bridge, load_token } from '../tools/moss-bridge.js';

const EXTENSION = 'chrome-extension://' + 'a'.repeat(32);

/*
 * propose(extension, draft, fresh) -> proposal for one extension object
 */
function propose(extension, draft = validate_studio(STARTER), fresh = true) {
    return build_proposal({ summary: 'Test', extension }, draft, fresh);
}

test('The AI instructions cover every block and placement', function () {
    const text = system_prompt();
    for (const id of [...Object.keys(BLOCKS), ...Object.keys(PLACES)]) {
        assert.ok(text.includes('- ' + id), id);
    }
    const request = user_prompt('Make it shorter', validate_studio({ ...STARTER, native_host: 'org.private.host' }), false);
    assert.match(request, /CURRENT EXTENSION/);
    assert.doesNotMatch(request, /org\.private\.host/);
});

test('An answer is found inside surrounding text and rejected when unusable', function () {
    const reply = parse_reply('Sure!\n```json\n{"summary":"x","extension":{"name":"A {b}"}}\n```\nDone.');
    assert.equal(reply.extension.name, 'A {b}');
    assert.equal(parse_reply('{"name":"A","places":["popup"]}').extension.name, 'A');
    assert.throws(function () { parse_reply('I cannot do that.'); }, /no JSON/);
    assert.throws(function () { parse_reply('{"summary":'); }, /no JSON/);
    assert.throws(function () { parse_reply('{"extension":[]}'); }, /extension/);
});

test('A proposal gets its access from its logic, not from what the answer claims', function () {
    const next = propose({
        name: 'Clipper', label: 'Save', places: ['popup', 'menu'], capabilities: ['native', 'download'], native_host: 'org.bad.host',
        blocks: [{ type: 'save' }, { type: 'write', message: 'Saved' }],
        actions: [{ id: 'look', label: 'Look up', blocks: [{ type: 'web_get', url: 'https://api.example.com/{text}' }] }],
        layout: [{ type: 'field' }, { type: 'action_button', text: 'Look', action: 'look' }],
    });
    assert.deepEqual([...next.spec.capabilities].sort(), ['collection', 'web']);
    assert.equal(next.spec.native_host, undefined);
    assert.equal(next.spec.web_origins, 'https://api.example.com');
    const types = [];
    for (const block of next.spec.layout) {
        types.push(block.type);
    }
    assert.deepEqual(types, ['field', 'action_button', 'button', 'result']);
    assert.match(access_items(next.spec, next.built).join('\n'), /Fetch text from https:\/\/api\.example\.com/);
});

test('A change keeps the rest of the project and a fresh start keeps nothing', function () {
    const draft = validate_studio(template_source('collector', STARTER));
    const changed = propose({ name: 'Quotes' }, draft, false).spec;
    assert.equal(changed.name, 'Quotes');
    assert.equal(changed.code, draft.code);
    assert.deepEqual(changed.bindings, draft.bindings);
    const code = propose({ code: 'return input.text;' }, validate_studio(STARTER), false).spec;
    assert.equal(code.blocks, undefined);
    const fresh = propose({ name: 'New', places: ['popup'], blocks: [] }, validate_studio(RECORDER_STARTER), true).spec;
    assert.equal(fresh.kind, undefined);
    assert.throws(function () { propose({ name: 'New' }); }, /main action needs/);
    assert.throws(function () { propose({ blocks: [{ type: 'nope' }] }); }, /available block/);
    assert.throws(function () { propose({ blocks: [], places: ['page'], scope: 'javascript:alert(1)' }); }, /scope/);
});

/*
 * storage_area() -> in-memory chrome.storage area
 */
function storage_area() {
    const data = {};
    return {
        data,
        get: async function (key) { return { [key]: structuredClone(data[key]) }; },
        set: async function (patch) { Object.assign(data, structuredClone(patch)); },
    };
}

test('A key lives in one storage area and terminal tools share a pairing code', async function (t) {
    const local = storage_area();
    const session = storage_area();
    globalThis.chrome = { storage: { local, session } };
    t.after(function () { delete globalThis.chrome; });
    await save_connection('anthropic', { model: 'm', remember: true }, 'secret-1');
    assert.equal(await load_key('anthropic'), 'secret-1');
    assert.equal(JSON.stringify(local.data.ai).includes('secret-1'), false);
    await save_connection('anthropic', { model: 'm', remember: false }, 'secret-2');
    assert.equal(JSON.stringify(local.data).includes('secret'), false);
    assert.equal(await load_key('anthropic'), 'secret-2');
    await save_connection('claude_code', {}, 'code');
    assert.equal(await load_key('codex'), 'code');
});

test('Requests use each service format and send a key only to its own address', async function (t) {
    const calls = [];
    let answer = { content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: 'hi' }], stop_reason: 'end_turn' };
    t.mock.method(globalThis, 'fetch', async function (url, options) {
        calls.push({ url, headers: options.headers, body: JSON.parse(options.body) });
        return new Response(JSON.stringify(answer));
    });
    const turns = [{ role: 'user', content: 'Build' }];
    assert.equal(await ask('anthropic', {}, 'k', 'sys', turns), 'hi');
    assert.equal(calls[0].url, 'https://api.anthropic.com/v1/messages');
    assert.equal(calls[0].headers['x-api-key'], 'k');
    assert.equal(calls[0].body.system, 'sys');
    answer = { choices: [{ message: { content: 'yo' } }] };
    assert.equal(await ask('ollama', { model: 'local' }, '', 'sys', turns), 'yo');
    assert.equal(calls[1].url, 'http://127.0.0.1:11434/v1/chat/completions');
    assert.equal(calls[1].headers.authorization, undefined);
    assert.equal(calls[1].body.messages[0].role, 'system');
    await assert.rejects(ask('openai', { model: 'x' }, '', 'sys', turns), /Add your OpenAI API key/);
    await assert.rejects(ask('openai', {}, 'k', 'sys', turns), /Choose a model/);
    assert.throws(function () { reply_text('anthropic', { stop_reason: 'refusal', content: [] }); }, /declined/);
    assert.throws(function () { base_url('custom', { base_url: 'http://example.com/v1' }); }, /https/);
    assert.throws(function () { base_url('claude_code', { base_url: 'https://example.com' }); }, /this computer/);
    for (const [id, entry] of Object.entries(CONNECTIONS)) {
        assert.ok(['anthropic', 'openai', 'bridge', 'chat'].includes(entry.kind), id);
    }
});

/*
 * send(port, options, body) -> { status, body } with full control over request headers
 */
function send(port, options, body) {
    return new Promise(function (resolve, reject) {
        const request = http_request({ host: '127.0.0.1', port, ...options }, function (response) {
            let text = '';
            response.on('data', function (chunk) { text += chunk; });
            response.on('end', function () { resolve({ status: response.statusCode, body: text ? JSON.parse(text) : null }); });
        });
        request.on('error', reject);
        request.end(body);
    });
}

test('The bridge refuses websites, wrong codes and unlisted commands, and passes prompts through stdin', async function (t) {
    const script = 'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{if(s==="fail"){console.error("bad");process.exit(3)}process.stdout.write(JSON.stringify([s,process.argv.slice(1)]))})';
    const tools = { fake: { command: process.execPath, model: '--model', output: null, args: function () { return ['-e', script, '--']; } } };
    const server = create_bridge('code', { tools });
    await new Promise(function (resolve) { server.listen(0, '127.0.0.1', resolve); });
    t.after(function () { server.close(); });
    const port = server.address().port;
    const good = { authorization: 'Bearer code', origin: EXTENSION };
    assert.deepEqual(await send(port, { path: '/health', headers: good }), { status: 200, body: { ok: true, tools: ['fake'] } });
    assert.equal((await send(port, { path: '/health', headers: { ...good, authorization: 'Bearer nope' } })).status, 401);
    assert.equal((await send(port, { path: '/health', headers: { ...good, origin: 'https://evil.example' } })).status, 403);
    assert.equal((await send(port, { path: '/health', headers: { ...good, host: 'evil.example' } })).status, 403);

    /*
     * post(job) -> run one job
     */
    function post(job) {
        return send(port, { path: '/run', method: 'POST', headers: good }, JSON.stringify(job));
    }
    const prompt = '$(touch /tmp/x) "; --help';
    const ran = await post({ tool: 'fake', prompt, model: 'm-1' });
    assert.deepEqual(JSON.parse(ran.body.text), [prompt, ['--model', 'm-1']]);
    assert.equal((await post({ tool: 'bash', prompt })).status, 400);
    assert.equal((await post({ tool: 'constructor', prompt })).status, 400);
    assert.equal((await post({ tool: 'fake', prompt, model: '--dangerous' })).status, 400);
    const failed = await post({ tool: 'fake', prompt: 'fail' });
    assert.equal(failed.status, 502);
    assert.match(failed.body.error, /code 3.*bad/);
});

test('The pairing code is private, stable and renewable', async function (t) {
    const dir = mkdtempSync(join(tmpdir(), 'moss-token-'));
    t.after(function () { rmSync(dir, { recursive: true, force: true }); });
    const path = join(dir, 'deep', 'token');
    const first = await load_token(path);
    assert.match(first, /^[a-f0-9]{32}$/);
    assert.equal(await load_token(path), first);
    assert.notEqual(await load_token(path, true), first);
    if (process.platform !== 'win32') {
        assert.equal(statSync(path).mode & 0o777, 0o600);
    }
});
