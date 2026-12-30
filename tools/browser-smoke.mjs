'use strict';

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.MOSS_PLAYWRIGHT || 'playwright');

/*
 * build(input, output) -> run the normal CLI builder
 */
function build(input, output) {
    execFileSync(process.execPath, ['tools/moss.js', 'build', input, '--out', output], { cwd: ROOT });
}

/*
 * launch(profile, extension) -> fresh Chromium context with one unpacked extension
 */
async function launch(profile, extension) {
    return chromium.launchPersistentContext(profile, {
        executablePath: process.env.MOSS_CHROMIUM,
        channel: 'chromium',
        headless: false,
        args: ['--load-extension=' + extension, '--disable-extensions-except=' + extension],
    });
}

/*
 * count_text(node, text) -> matching text nodes including closed shadow DOM
 */
function count_text(node, text) {
    let count = Number(node.nodeValue === text);
    for (const child of (node.children || []).concat(node.shadowRoots || [])) {
        count += count_text(child, text);
    }
    return count;
}

/*
 * smoke_toast(temp, origin) -> compare the CLI bundle and run the standalone example
 */
async function smoke_toast(temp, origin) {
    const output = join(temp, 'toast');
    build('examples/page-toast/page-toast.moss', output);
    const actual = JSON.parse(await readFile(join(output, 'manifest.json'), 'utf8'));
    const baseline = JSON.parse(await readFile(join(ROOT, 'tests/fixtures/page-toast/dashboard-manifest.json'), 'utf8'));
    assert.deepEqual(actual, baseline);
    const context = await launch(join(temp, 'toast-profile'), output);
    try {
        const page = context.pages()[0];
        await page.goto(origin + '/moss-toast.html');
        await page.getByRole('button', { name: 'Show toast' }).click();
        const cdp = await context.newCDPSession(page);
        const { root } = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
        assert.equal(count_text(root, 'Moss is working'), 1);
    } finally {
        await context.close();
    }
}

/*
 * select_and_save(page, text) -> invoke Chromium's assigned extension shortcut
 */
async function select_and_save(page, text) {
    await page.bringToFront();
    await page.locator('#sample').evaluate(function (el, value) {
        el.textContent = value;
        window.getSelection().selectAllChildren(el);
    }, text);
    execFileSync('python3', [join(ROOT, 'tools/browser-keys.py'), 'Control_L', 'Shift_L', 'y']);
}

/*
 * smoke_collector(temp, origin) -> verify the worker resumes on its next event
 */
async function smoke_collector(temp, origin) {
    const output = join(temp, 'collector');
    build('examples/selection-collector/moss.json', output);
    const context = await launch(join(temp, 'collector-profile'), output);
    try {
        const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
        const base = 'chrome-extension://' + new URL(worker.url()).hostname;
        const fixture = context.pages()[0];
        await fixture.goto(origin + '/smoke.html');
        const popup = await context.newPage();
        await popup.goto(base + '/popup.html');
        await select_and_save(fixture, 'First selection');
        await popup.waitForFunction(async function () {
            const state = await chrome.storage.local.get({ entries: [] });
            return state.entries.length === 1 && state.entries[0].text === 'First selection';
        });
        const internals = await context.newPage();
        await internals.goto('chrome://serviceworker-internals/');
        const row = internals.locator('.serviceworker-item:has-text(' + JSON.stringify(base) + ')');
        await row.getByRole('button', { name: 'Stop', exact: true }).click();
        await row.getByText('STOPPED', { exact: false }).first().waitFor();
        await select_and_save(fixture, 'After worker stop');
        await popup.waitForFunction(async function () {
            const state = await chrome.storage.local.get({ entries: [] });
            return state.entries.length === 2 && state.entries[0].text === 'After worker stop' && state.entries[1].text === 'First selection';
        });
    } finally {
        await context.close();
    }
}

/*
 * serve() -> loopback server for the two checked-in HTML fixtures
 */
async function serve() {
    const fixtures = {
        '/moss-toast.html': await readFile(join(ROOT, 'examples/page-toast/moss-toast.html')),
        '/smoke.html': await readFile(join(ROOT, 'examples/selection-collector/smoke.html')),
    };
    const server = createServer(function (request, response) {
        if (!Object.hasOwn(fixtures, request.url)) {
            response.writeHead(404).end();
            return;
        }
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(fixtures[request.url]);
    });
    await new Promise(function (resolve, reject) {
        server.once('error', reject).listen(0, '127.0.0.1', resolve);
    });
    return server;
}

const temp = await mkdtemp(join(tmpdir(), 'moss-browser-'));
const server = await serve();
try {
    const origin = 'http://127.0.0.1:' + server.address().port;
    await smoke_toast(temp, origin);
    console.log('B6: standalone toast and dashboard manifest parity passed.');
    await smoke_collector(temp, origin);
    console.log('E6: the first shortcut after stopping the worker saved exactly once.');
} finally {
    server.close();
    await rm(temp, { recursive: true, force: true });
}
