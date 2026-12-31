'use strict';
/*
 * Makes one extension of every kind the way a customer would, in a real browser:
 * 1 Make, 2 Use, 3 Export. Each is then checked at work, not only created.
 *
 * MOSS_PLAYWRIGHT  path to a playwright package     MOSS_CHROMIUM  browser executable
 * MOSS_ONLY        optional kinds, such as popup,clicks. "ai" runs only when named here: it
 *                  asks the Claude Code installed on this computer
 * MOSS_VIDEO       optional folder: record the screen, one kind at a time and slowly enough to
 *                  follow. Needs ffmpeg and a 1280x900 display
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { caption, film, open_moss, panel_text, pause, press, press_panel, VIDEO } from './demo-kit.mjs';
import { create_bridge } from './moss-bridge.js';

const AT_ONCE = VIDEO ? 1 : 4; // browsers side by side; a recording needs the screen to itself

const WEBSITE = '<!doctype html><meta charset="utf-8"><title>Garden notes</title>' +
    '<style>body{font:18px/1.6 system-ui;max-width:640px;margin:48px auto;padding:0 20px}button{font:inherit;padding:8px 16px}</style>' +
    '<h1>Garden notes</h1><p id="quote">Moss grows best in shade.</p>' +
    '<p>Read more at https://example.com/moss or https://example.com/ferns.</p>' +
    '<button id="water">Water the moss</button> <output id="count">0</output>' +
    '<script>water.onclick=function(){count.textContent=Number(count.textContent)+1}</script>';

/*
 * make(kit, starter, name) -> step 1: New extension, choose an example, name it
 */
async function make(kit, starter, name) {
    const { page } = kit;
    await page.goto(kit.home);
    await page.locator('#extensions .extension').first().waitFor();
    await caption(page, '1  Make: ' + name);
    await press(page, page.locator('#new'));
    const card = page.locator(`[data-starter=${starter}]`);
    await page.locator('#new-extension[open]').waitFor();
    await press(page, page.locator('[data-go=tool]'));
    if (!await card.isVisible()) {
        await press(page, page.locator('#new-more summary'));
    }
    await press(page, card);
    await page.locator('#name').fill(name);
    await page.locator('#name').blur();
    await pause(page, 900);
}

/*
 * use(kit) -> step 2
 */
async function use(kit) {
    await caption(kit.page, '2  Use');
    await press(kit.page, kit.page.locator('#run-in-moss'));
    await kit.page.waitForURL(/live\.html/);
    await kit.page.locator('#app-badge').getByText('On', { exact: true }).waitFor();
    await pause(kit.page, 900);
}

/*
 * export_it(kit) -> step 3: the downloaded zip, unpacked, must be a complete extension
 */
async function export_it(kit) {
    await caption(kit.page, '3  Export');
    const saved = kit.page.waitForEvent('download');
    await press(kit.page, kit.page.locator('#download-zip'));
    const folder = join(kit.temp, 'export');
    assert.match((await saved).suggestedFilename(), /^(?!moss-)[a-z0-9-]+-extension\.zip$/);
    await (await saved).saveAs(folder + '.zip');
    execFileSync('unzip', ['-q', folder + '.zip', '-d', folder]);
    const manifest = JSON.parse(await readFile(join(folder, 'manifest.json'), 'utf8'));
    assert.equal(manifest.manifest_version, 3);
    await caption(kit.page, 'Done');
    return manifest;
}

/*
 * site_tab(kit) -> the sample website in a tab of its own
 */
async function site_tab(kit) {
    const tab = await kit.context.newPage();
    await tab.goto(kit.site);
    return tab;
}

/*
 * show(kit, tab, text) -> bring a tab to the front and describe it
 */
async function show(kit, tab, text) {
    await tab.bringToFront();
    await caption(tab, text);
}

/*
 * simple(starter, name, before, check) -> a kind whose own button gives the answer
 */
function simple(starter, name, before, check) {
    return async function (kit) {
        await make(kit, starter, name);
        await use(kit);
        await before(kit);
        await press(kit.page, kit.page.locator('#live-view form button').first());
        await kit.page.waitForFunction(function (expected) {
            const node = document.querySelector('#live-view output');
            return node && new RegExp(expected).test(node.textContent);
        }, check, { timeout: 20000 });
        await pause(kit.page, 1200);
        return export_it(kit);
    };
}

/*
 * nothing() -> no preparation
 */
async function nothing() {}

/*
 * type_words(kit) -> put some text in the extension's field
 */
async function type_words(kit) {
    await kit.page.locator('#live-view form :is(input, textarea)').first().fill('  moss   grows best in shade  ');
}

/*
 * make_quotes(kit) -> right-click on a website saves the selected words
 */
async function make_quotes(kit) {
    await make(kit, 'collector', 'Save quotes');
    await use(kit);
    const site = await site_tab(kit);
    await show(kit, site, 'Select words, right-click, choose Save quotes');
    await site.locator('#quote').selectText();
    await pause(site, 1200);
    // A browser test cannot press the browser's own right-click menu, so send its event.
    const opened = kit.context.waitForEvent('page');
    await kit.worker.evaluate(async function (address) {
        const app = Object.values((await chrome.storage.local.get('studio_apps')).studio_apps)[0];
        const [tab] = await chrome.tabs.query({ url: address });
        chrome.contextMenus.onClicked.dispatch({ menuItemId: 'moss-app:' + app.id, selectionText: 'Moss grows best in shade.' }, tab);
    }, kit.site + '*');
    const result = await opened;
    await result.locator('#collection-list').getByText('Moss grows best in shade.').waitFor();
    assert.equal(result.url().includes('shade'), false);
    await show(kit, result, 'Saved');
    kit.page = result;
    return export_it(kit);
}

/*
 * make_helper(kit) -> a panel on the website itself
 */
async function make_helper(kit) {
    await make(kit, 'page_helper', 'Page helper');
    await kit.page.locator('#scope').fill(kit.site_scope);
    await kit.page.locator('#scope').blur();
    await use(kit);
    const site = await site_tab(kit);
    await site.locator('moss-studio-view').waitFor({ state: 'attached' });
    await show(kit, site, 'It is on the website');
    await kit.page.bringToFront();
    return export_it(kit);
}

/*
 * make_clicks(kit) -> record a click on the website, reload it and play the click again
 */
async function make_clicks(kit) {
    await make(kit, 'recorder', 'Repeat my clicks');
    await kit.page.locator('#scope').fill(kit.site_scope);
    await kit.page.locator('#scope').blur();
    await use(kit);
    const site = await site_tab(kit);
    await site.locator('moss-studio-view').waitFor({ state: 'attached' });
    await show(kit, site, 'Record a click');
    // The panel is closed to the website's own code, so find its buttons by position.
    await press_panel(site, 'Record');
    await press(site, site.locator('#water'));
    await press_panel(site, 'Stop');
    await site.reload();
    await site.locator('moss-studio-view').waitFor({ state: 'attached' });
    assert.equal(await site.locator('#count').innerText(), '0');
    await show(kit, site, 'After a reload, play it again');
    await press_panel(site, 'Play');
    await site.locator('#count').getByText('1', { exact: true }).waitFor().catch(async function (error) {
        throw new Error('Playback did not click. The panel says: ' + await panel_text(site) + '\n' + error.message);
    });
    await pause(site, 1200);
    await kit.page.bringToFront();
    return export_it(kit);
}

/*
 * make_import(kit) -> a userscript from a file, given another website without touching its code
 */
async function make_import(kit) {
    const { page } = kit;
    const file = join(kit.temp, 'greeting.user.js');
    await writeFile(file, '// ==UserScript==\n// @name Greeting\n// @version 1.0\n// @match https://old.example/*\n// ==/UserScript==\n' +
        'document.querySelector("h1").textContent = "Hello from my userscript";\n');
    await page.goto(kit.home);
    await page.locator('#extensions .extension').first().waitFor();
    await caption(page, '1  Make: import a userscript');
    await press(page, page.locator('#import'));
    await pause(page, 900);
    await page.locator('#import-file').setInputFiles(file);
    await page.waitForURL(/script\.html\?id=/);
    await page.locator('#basic-sites').fill(kit.site_scope);
    await page.locator('#basic-sites').blur();
    return finish_code(kit, 'Hello from my userscript');
}

/*
 * make_code(kit) -> written by hand
 */
async function make_code(kit) {
    const { page } = kit;
    await page.goto(kit.home);
    await page.locator('#extensions .extension').first().waitFor();
    await caption(page, '1  Make: write code');
    await press(page, page.locator('#new'));
    await press(page, page.locator('#new-code'));
    await page.waitForURL(/script\.html\?id=/);
    await page.locator('#code').fill('// ==Moss==\n// name: My code\n// version: 1.0.0\n// sandbox: isolated\n// match: ' + kit.site_scope +
        '\n// ==/Moss==\n\ndocument.querySelector("h1").textContent = "Hello from my code";\n');
    await pause(page, 1000);
    return finish_code(kit, 'Hello from my code');
}

/*
 * finish_code(kit, words) -> steps 2 and 3 for a code extension, seen working on the website
 */
async function finish_code(kit, words) {
    const { page } = kit;
    await caption(page, '2  Use');
    await press(page, page.locator('#use'));
    await page.getByText(/^It is on\./).waitFor();
    const site = await site_tab(kit);
    await site.locator('h1').getByText(words).waitFor();
    await show(kit, site, 'It works on the website');
    await page.bringToFront();
    await caption(page, '3  Export');
    await press(page, page.locator('#export'));
    await page.locator('#ex-files li').first().waitFor();
    const saved = page.waitForEvent('download');
    await press(page, page.locator('#ex-download'));
    const folder = join(kit.temp, 'export');
    await (await saved).saveAs(folder + '.zip');
    execFileSync('unzip', ['-q', folder + '.zip', '-d', folder]);
    await caption(page, 'Done');
    const [inside] = await readdir(folder);
    return JSON.parse(await readFile(join(folder, inside, 'manifest.json'), 'utf8'));
}

/*
 * make_later(starter, name, key) -> a kind Chrome only allows as its own extension; Use must say so
 */
function make_later(starter, name, key) {
    return async function (kit) {
        await make(kit, starter, name);
        await use(kit);
        await kit.page.locator('#live-note-text').getByText(/starts working after 3 Export/).waitFor();
        const manifest = await export_it(kit);
        assert.ok(JSON.stringify(manifest).includes(key), key);
        return manifest;
    };
}

/*
 * make_with_ai(kit) -> described in words, built by Claude Code, reviewed and used
 */
async function make_with_ai(kit) {
    const { page } = kit;
    const pairing = 'demo-' + crypto.randomUUID();
    const bridge = create_bridge(pairing, {});
    await new Promise(function (resolve) { bridge.listen(0, '127.0.0.1', resolve); });
    try {
        await page.goto(new URL('../studio/index.html', kit.home).href);
        await page.locator('#ai-connection').click();
        await page.locator('#ai-provider').selectOption('claude_code');
        await page.locator('#ai-url').fill('http://127.0.0.1:' + bridge.address().port);
        await page.locator('#ai-key').fill(pairing);
        await page.locator('#ai-save').click();
        await page.locator('#ai-settings').waitFor({ state: 'hidden' });
        await page.goto(kit.home);
        await page.locator('#extensions .extension').first().waitFor();
        await caption(page, '1  Make: describe it to AI');
        await press(page, page.locator('#new'));
        await press(page, page.locator('[data-go=describe]'));
        await page.locator('#new-request').pressSequentially('Turn a list of names into alphabetical order and number them', { delay: VIDEO ? 35 : 0 });
        await press(page, page.locator('#new-describe button'));
        await caption(page, 'Claude Code is building it');
        await page.locator('#ai-review[open]').waitFor({ timeout: 90000 });
        await caption(page, 'Check it, then use it');
        await pause(page, 1500);
        await press(page, page.locator('#ai-accept'));
        await use(kit);
        await page.locator('#live-view form :is(input, textarea)').first().fill('Zara\nMina\nArun');
        await press(page, page.locator('#live-view form button').first());
        await page.waitForFunction(function () {
            const node = document.querySelector('#live-view output');
            return node && /1\D+Arun[\s\S]*2\D+Mina[\s\S]*3\D+Zara/.test(node.textContent);
        });
        await pause(page, 1800);
        return await export_it(kit);
    } finally {
        bridge.close();
    }
}

// Every kind: file name, title, how to make and check it, and whether it needs Allow User Scripts.
const KINDS = [
    ['popup', 'Toolbar tool', simple('popup', 'Count words', type_words, '5 words'), false],
    ['panel', 'Side panel', simple('panel', 'Clean up text', type_words, 'moss grows best in shade'), false],
    ['links', 'Reads the page', simple('page_links', 'Page links', async function (kit) {
        await site_tab(kit);
        await kit.page.bringToFront();
        await kit.page.locator('#target-tab option', { hasText: 'Garden notes' }).waitFor({ state: 'attached' });
        await kit.page.locator('#target-tab').selectOption({ label: 'Garden notes' });
    }, 'example\\.com/ferns'), false],
    ['quotes', 'Right-click menu', make_quotes, false],
    ['helper', 'Panel on a website', make_helper, true],
    ['clicks', 'Click recorder', make_clicks, true],
    ['import', 'Imported userscript', make_import, true],
    ['code', 'Written in code', make_code, true],
    ['newtab', 'New tab page', make_later('newtab', 'My new tab', 'newtab'), false],
    ['schedule', 'Scheduled task', make_later('alarm', 'Every 15 minutes', 'alarms'), false],
    ['ai', 'Built with AI', make_with_ai, false],
];

/*
 * run_kind(kind, temp, site) -> milliseconds from New extension to a finished export
 */
async function run_kind(kind, temp, site) {
    const [file, , work, needs_scripts] = kind;
    const folder = join(temp, file);
    await mkdir(folder);
    const kit = await open_moss(join(folder, 'profile'), needs_scripts);
    const { context, problems } = kit;
    Object.assign(kit, { temp: folder, site: site + '/', site_scope: site.replace(/:\d+$/, '') + '/*' });
    context.setDefaultTimeout(8000);
    const stop = VIDEO ? film(join(VIDEO, file + '.mp4')) : null;
    try {
        const start = Date.now();
        const manifest = await work(kit);
        const time = Date.now() - start;
        await pause(kit.page, 800);
        assert.deepEqual(problems, []);
        assert.ok(manifest.name);
        return time;
    } finally {
        if (stop !== null) {
            await stop();
        }
        await context.close();
    }
}

const temp = await mkdtemp(join(tmpdir(), 'moss-types-'));
const server = createServer(function (request, response) {
    response.setHeader('Content-Type', 'text/html; charset=utf-8');
    response.end(WEBSITE);
});
await new Promise(function (resolve) { server.listen(0, '127.0.0.1', resolve); });
const site = 'http://127.0.0.1:' + server.address().port;
const only = process.env.MOSS_ONLY ? process.env.MOSS_ONLY.split(',') : null;
const waiting = [];
for (const kind of KINDS) {
    if (only === null ? kind[0] !== 'ai' : only.includes(kind[0])) {
        waiting.push(kind);
    }
}
let failures = 0;

/*
 * take_turns() -> work through the kinds that are left
 */
async function take_turns() {
    while (waiting.length) {
        const kind = waiting.shift();
        try {
            const time = await run_kind(kind, temp, site);
            console.log(kind[1] + ': made, used and exported' + (VIDEO ? '.' : ' in ' + (time / 1000).toFixed(1) + ' s.'));
        } catch (error) {
            failures++;
            console.error(kind[1] + ' FAILED: ' + error.stack.split('\n').slice(0, 9).join('\n'));
        }
    }
}

try {
    if (VIDEO) {
        await mkdir(VIDEO, { recursive: true });
    }
    const lanes = [];
    for (let i = 0; i < AT_ONCE; i++) {
        lanes.push(take_turns());
    }
    await Promise.all(lanes);
    process.exitCode = failures ? 1 : 0;
} finally {
    server.close();
    await rm(temp, { recursive: true, force: true });
}
