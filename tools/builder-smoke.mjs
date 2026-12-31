'use strict';
/*
 * Real-browser check of the visual builder: blocks, drag and drop, the web block,
 * Build with AI over an API and over the terminal bridge, and an exported extension
 * that reads a page. Uses local stand-ins for the AI services, so it needs no account.
 *
 * MOSS_PLAYWRIGHT  path to a playwright package     MOSS_CHROMIUM  browser executable
 * MOSS_SHOTS       optional folder for screenshots
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STARTER } from '../src/lib/studio.js';
import { template_source } from '../src/lib/studio-templates.js';
import { create_bridge } from './moss-bridge.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.MOSS_PLAYWRIGHT || 'playwright');
const PAIRING = 'smoke-code';

const ANSWER = {
    summary: 'Shouts whatever you type.',
    extension: {
        name: 'Shouter', label: 'Shout', places: ['popup'], sample: 'hello',
        blocks: [{ type: 'change_case', to: 'UPPERCASE' }, { type: 'write', message: '{text}!' }],
        layout: [{ type: 'heading' }, { type: 'field' }, { type: 'button' }, { type: 'result' }, { type: 'text', text: 'Made by a test.' }],
    },
};

/*
 * launch(profile, extension) -> browser with one unpacked extension
 */
async function launch(profile, extension) {
    const context = await chromium.launchPersistentContext(profile, {
        executablePath: process.env.MOSS_CHROMIUM, channel: process.env.MOSS_CHROMIUM ? undefined : 'chromium', headless: false,
        viewport: { width: 1280, height: 900 },
        args: ['--load-extension=' + extension, '--disable-extensions-except=' + extension],
    });
    // These checks go through every control, so Studio shows all options.
    await context.addInitScript(function () {
        if (location.protocol === 'chrome-extension:' && location.origin !== 'null') {
            try {
                localStorage.setItem('moss.studio.detail', 'all');
            } catch (error) {
                // a sandboxed page has no storage
            }
        }
    });
    return context;
}

/*
 * extension_base(context) -> chrome-extension:// address of the loaded extension
 */
async function extension_base(context) {
    const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
    return 'chrome-extension://' + new URL(worker.url()).hostname;
}

/*
 * listen(server) -> start on a free loopback port and return its address
 */
async function listen(server) {
    await new Promise(function (resolve) { server.listen(0, '127.0.0.1', resolve); });
    return 'http://127.0.0.1:' + server.address().port;
}

/*
 * shot(page, name) -> keep a screenshot when MOSS_SHOTS is set
 */
async function shot(page, name) {
    if (process.env.MOSS_SHOTS) {
        await page.screenshot({ path: join(process.env.MOSS_SHOTS, name + '.png') });
    }
}

/*
 * steps(page) -> block names in the stack, top to bottom
 */
function steps(page) {
    return page.locator('#block-stack .block-head strong').allTextContents();
}

/*
 * use_connection(page, id, address, key, model) -> fill in and test an AI connection
 */
async function use_connection(page, id, address, key, model) {
    await page.locator('#ai-connection').click();
    await page.locator('#ai-provider').selectOption(id);
    await page.locator('#ai-url').fill(address);
    await page.locator('#ai-key').fill(key);
    await page.locator('#ai-test').click();
    await page.locator('#ai-test-result').getByText(/^Connected/).waitFor({ timeout: 10000 });
    if (model) {
        await page.locator('#ai-model').fill(model);
    }
    await shot(page, 'connection-' + id);
    await page.locator('#ai-save').click();
}

/*
 * smoke_blocks(page, origin) -> build, reorder and undo logic without typing code
 */
async function smoke_blocks(page, origin) {
    assert.deepEqual(await steps(page), ['Count']);
    await page.getByRole('button', { name: 'Remove Count, step 1' }).click();
    await page.locator('[data-block=tidy]').click();
    await page.locator('[data-block=write]').click();
    await page.locator('#block-stack li').nth(1).locator('input').fill('Clean: {text}');
    await page.locator('#block-stack li').nth(1).locator('input').blur();
    await page.locator('[data-block=change_case]').dragTo(page.locator('#block-stack li').first(), { targetPosition: { x: 30, y: 3 } });
    assert.deepEqual(await steps(page), ['Change case', 'Tidy spaces', 'Write text']);
    // A block that is still landing cannot be picked up yet.
    await page.waitForFunction(function () { return document.querySelector('#block-stack').getAnimations({ subtree: true }).length === 0; });
    await page.locator('#block-stack li').first().dragTo(page.locator('#block-stack li').last(), { sourcePosition: { x: 20, y: 12 }, targetPosition: { x: 30, y: 100 } });
    assert.deepEqual(await steps(page), ['Tidy spaces', 'Write text', 'Change case']);
    await page.locator('#preview input').fill('  hello   moss ');
    await page.locator('#preview').getByRole('button', { name: 'Count words' }).click();
    await page.locator('#preview output').getByText('CLEAN: HELLO MOSS', { exact: true }).waitFor();
    await shot(page, 'blocks');
    await page.locator('#undo').click();
    assert.deepEqual(await steps(page), ['Change case', 'Tidy spaces', 'Write text']);

    // A step for lines needs a field that holds lines; undo brings the one-line field back.
    assert.equal(await page.locator('#preview textarea').count(), 0);
    await page.locator('[data-block=sort_lines]').click();
    await page.locator('#preview textarea').fill('pear\napple');
    await page.locator('#undo').click();
    await page.locator('#preview input').waitFor();

    await page.locator('#block-stacks').selectOption('lookup');
    await page.locator('#block-stack li').first().locator('input').fill(origin + '/lookup?q={text}');
    await page.locator('#block-stack li').first().locator('input').blur();
    assert.equal(await page.locator('#web_origins').inputValue(), origin);
    await page.locator('#preview input').fill('a&b');
    await page.locator('#preview').getByRole('button', { name: 'Count words' }).click();
    await page.locator('#preview output').getByText('You asked for a&b', { exact: true }).waitFor();
    await page.locator('#block-stacks').selectOption('words');
    assert.equal(await page.locator('#web_origins').inputValue(), '');
    assert.equal(await page.locator('#access').innerText(), 'No site or browser permissions needed.');
}

/*
 * smoke_arrange(page) -> move a part inside the preview and drop a new one in
 */
async function smoke_arrange(page) {
    await page.locator('#arrange').click();
    const parts = page.locator('#preview .arrange-part');
    assert.equal(await parts.count(), 4);
    await parts.nth(3).dragTo(parts.nth(0), { targetPosition: { x: 20, y: 2 } });
    assert.equal(await parts.nth(0).getAttribute('data-part'), 'Result');
    await page.locator('#lego-bricks').getByText('+ Note', { exact: true }).dragTo(parts.nth(0), { targetPosition: { x: 20, y: 2 } });
    assert.equal(await parts.nth(0).getAttribute('data-part'), 'Status note');
    await shot(page, 'arrange');
    await page.locator('#arrange').click();
    assert.equal(await page.locator('#preview .arrange-part').count(), 0);
    await page.locator('#preview').getByRole('button', { name: 'Count words' }).click();
    await page.locator('#preview output').getByText('2 words', { exact: true }).waitFor();
}

/*
 * build_with_ai(page, request) -> ask, review and accept
 */
async function build_with_ai(page, request) {
    await page.locator('#ai-request').fill(request);
    await page.locator('#ai-build').click();
    await page.locator('#ai-progress .build-block').first().waitFor();
    assert.match(await page.title(), /^Building/);
    await page.locator('#ai-review[open]').waitFor({ timeout: 15000 });
    assert.equal(await page.locator('#ai-progress').isVisible(), false);
    assert.doesNotMatch(await page.title(), /^Building/);
    assert.ok(await page.locator('.build-steps .is-done').count() >= 2, 'every step ends with a tick');
    assert.equal(await page.locator('#ai-review-name').innerText(), 'Shouter');
    assert.match(await page.locator('#ai-review-logic').innerText(), /Change case · UPPERCASE/);
    await shot(page, 'review');
    await page.locator('#ai-accept').click();
    assert.deepEqual(await steps(page), ['Change case', 'Write text']);
    await page.locator('#preview').getByRole('button', { name: 'Shout' }).click();
    await page.locator('#preview output').getByText('HELLO!', { exact: true }).waitFor();
}

/*
 * smoke_studio(temp, origin, requests) -> run every builder flow in the Moss Studio page
 */
async function smoke_studio(temp, origin, requests) {
    const script = 'process.stdin.resume().on("end",()=>setTimeout(()=>process.stdout.write(' + JSON.stringify(JSON.stringify(ANSWER)) + '),600))';
    const bridge = create_bridge(PAIRING, { tools: { claude: { command: process.execPath, model: '--model', output: null, args: function () { return ['-e', script, '--']; } } } });
    const bridge_address = await listen(bridge);
    const context = await launch(join(temp, 'studio'), ROOT);
    try {
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', function (error) { errors.push(error.message); });
        await page.goto(await extension_base(context) + '/src/studio/index.html');
        await page.locator('#block-stack li').first().waitFor();
        await shot(page, 'studio');
        await smoke_blocks(page, origin);
        console.log('Blocks: add, drag, reorder, undo, web fetch and least access passed.');
        await smoke_arrange(page);
        console.log('Preview: drag to rearrange and drop a new part passed.');
        await use_connection(page, 'custom', origin + '/v1', 'test-key', 'test-model');
        await build_with_ai(page, 'Shout my text');
        assert.equal(requests.length, 2, 'the first, broken answer is repaired once');
        assert.equal(requests[0].key, 'Bearer test-key');
        assert.match(requests[1].body.messages[3].content, /could not build that answer/);
        await page.locator('#undo').click();
        assert.deepEqual(await steps(page), ['Count']);
        console.log('AI over an API: request, one repair, review, accept and undo passed.');
        await use_connection(page, 'claude_code', bridge_address, PAIRING, '');
        await build_with_ai(page, 'Shout my text');
        console.log('AI over the terminal bridge passed.');
        const stored = await page.evaluate(async function () {
            return JSON.stringify(await chrome.storage.local.get(null)) + JSON.stringify(localStorage);
        });
        assert.equal(stored.includes('test-key') || stored.includes(PAIRING), false);
        await page.setViewportSize({ width: 390, height: 800 });
        assert.equal(await page.evaluate(function () { return document.documentElement.scrollWidth <= innerWidth; }), true);
        await shot(page, 'narrow');
        await page.setViewportSize({ width: 1280, height: 900 });
        await page.emulateMedia({ colorScheme: 'dark' });
        await shot(page, 'dark');
        assert.deepEqual(errors, []);
    } finally {
        await context.close();
        bridge.close();
    }
}

/*
 * smoke_export(temp, origin) -> an exported popup reads and changes the page behind it
 */
async function smoke_export(temp, origin) {
    const source = join(temp, 'studio.json');
    const output = join(temp, 'export');
    const spec = template_source('page_links', STARTER);
    spec.actions = [{ id: 'hide', label: 'Hide ads', code: 'return "Hidden " + await studio.hide(".ad");' }];
    spec.layout = [{ id: 'f', type: 'field' }, { id: 'b', type: 'button' }, { id: 'h', type: 'action_button', text: 'Hide ads', action: 'hide' }, { id: 'r', type: 'result' }];
    await writeFile(source, JSON.stringify(spec));
    execFileSync(process.execPath, ['tools/moss.js', 'build', source, '--out', output], { cwd: ROOT });
    // Chrome shares the page only after a real click or key press, so the test uses a key.
    const manifest_path = join(output, 'manifest.json');
    const manifest = JSON.parse(await readFile(manifest_path, 'utf8'));
    manifest.commands = { _execute_action: { suggested_key: { default: 'Ctrl+Shift+Y' } } };
    await writeFile(manifest_path, JSON.stringify(manifest));
    const context = await launch(join(temp, 'export-profile'), output);
    try {
        const base = await extension_base(context);
        const page = context.pages()[0];
        await page.goto(origin + '/article');
        const helper = await context.newPage();
        await helper.goto(base + '/popup.html');
        await page.bringToFront();
        execFileSync('python3', [join(ROOT, 'tools/browser-keys.py'), 'Control_L', 'Shift_L', 'y']);
        const links = await popup_result(helper, 'Find links', /example/);
        assert.equal(links, 'https://one.example/a\nhttps://two.example/b');
        assert.equal(await popup_result(helper, 'Hide ads', /^Hidden/), 'Hidden 1');
        assert.equal(await page.locator('.ad').isVisible(), false);
    } finally {
        await context.close();
    }
}

/*
 * popup_result(helper, label, pattern) -> press a button in the open popup and wait for its result
 */
async function popup_result(helper, label, pattern) {
    await helper.waitForFunction(function (wanted) {
        const popup = chrome.extension.getViews({ type: 'popup' })[0];
        for (const button of popup ? popup.document.querySelectorAll('form button') : []) {
            if (button.textContent === wanted) {
                button.click();
                return true;
            }
        }
        return false;
    }, label, { polling: 100, timeout: 10000 });
    const result = await helper.waitForFunction(function (source) {
        const popup = chrome.extension.getViews({ type: 'popup' })[0];
        const text = popup.document.querySelector('form output').textContent;
        const problem = popup.document.querySelector('main > output').textContent;
        return new RegExp(source).test(text) ? text : (problem && problem !== 'Running…' ? 'Problem: ' + problem : false);
    }, pattern.source, { polling: 100, timeout: 10000 });
    return result.jsonValue();
}

const requests = [];
const site = createServer(async function (request, response) {
    const url = new URL(request.url, 'http://localhost');
    let body = '';
    for await (const chunk of request) {
        body += chunk;
    }
    const types = { '/article': 'text/html' };
    response.writeHead(200, { 'content-type': types[url.pathname] || 'application/json' });
    if (url.pathname === '/lookup') {
        response.end(JSON.stringify({ description: 'You asked for ' + url.searchParams.get('q') }));
    } else if (url.pathname === '/article') {
        response.end('<!doctype html><title>Fixture</title><p>See https://one.example/a and https://two.example/b</p><p class="ad">Ad</p>');
    } else if (url.pathname === '/v1/models') {
        response.end(JSON.stringify({ data: [{ id: 'test-model' }] }));
    } else if (url.pathname !== '/v1/chat/completions') {
        response.end('{}');
    } else {
        requests.push({ key: request.headers.authorization, body: JSON.parse(body) });
        const answer = requests.length === 1 ? { extension: { blocks: [{ type: 'made_up' }] } } : ANSWER;
        await new Promise(function (resolve) { setTimeout(resolve, 600); }); // a real AI is never instant, and the loading scene has to be seen
        response.end(JSON.stringify({ choices: [{ message: { content: '```json\n' + JSON.stringify(answer) + '\n```' } }] }));
    }
});
const temp = await mkdtemp(join(tmpdir(), 'moss-builder-'));
try {
    const origin = await listen(site);
    await smoke_studio(temp, origin, requests);
    await smoke_export(temp, origin);
    console.log('Exported popup read the page and hid an element after a real key press.');
} finally {
    site.close();
    await rm(temp, { recursive: true, force: true });
}
