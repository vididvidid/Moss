'use strict';

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RECORDER_STARTER, STARTER } from '../src/lib/studio.js';
import { TEMPLATES, template_source } from '../src/lib/studio-templates.js';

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
    const context = await chromium.launchPersistentContext(profile, {
        executablePath: process.env.MOSS_CHROMIUM,
        channel: 'chromium',
        headless: false,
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
 * smoke_launcher(temp, origin) -> exercise the native toolbar popup against a local article
 */
async function smoke_launcher(temp, origin) {
    const context = await launch(join(temp, 'launcher-profile'), ROOT);
    try {
        const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
        const dashboard = await context.newPage();
        await dashboard.goto('chrome://extensions/?id=' + new URL(worker.url()).hostname);
        await dashboard.locator('#allow-user-scripts cr-toggle').click();
        await dashboard.goto(new URL('dashboard/index.html', worker.url()).href);
        await dashboard.getByRole('link', { name: 'New extension' }).waitFor();
        assert.equal(await dashboard.evaluate(async function () {
            return (await chrome.action.getPopup({})).endsWith('/popup/list.html');
        }), true);
        await dashboard.evaluate(async function () {
            const scripts = {};
            for (let i = 0; i < 20; i++) {
                const id = 'tool' + i;
                const code = '// ==Moss==\n// name: Tool ' + i + '\n// folder: Set ' + (i % 4) +
                    '\n// match: http://127.0.0.1/*\n// ==/Moss==\n';
                scripts[id] = { id, code, options: {}, enabled: i !== 19 };
            }
            const launcher = { order: Object.keys(scripts), pins: ['tool17', 'tool18', 'tool19'] };
            await chrome.storage.local.set({ scripts, launcher, settings: { 'popup.layout': 'grid', 'popup.on_toggle': 'nothing', 'general.on_switch': 'nothing' } });
        });
        await dashboard.waitForFunction(async function () {
            return (await chrome.action.getPopup({})).endsWith('/popup/popup.html');
        });
        const site = await context.newPage();
        await site.goto(origin + '/article.html');
        await worker.evaluate(function () { return chrome.action.openPopup(); });

        const cdp = await context.newCDPSession(site);
        const targets = (await cdp.send('Target.getTargets')).targetInfos;
        let native;
        for (const target of targets) {
            if (target.url.endsWith('/popup/popup.html')) {
                native = target;
                break;
            }
        }
        assert.ok(native, 'Chrome should expose a native toolbar popup target');
        const { sessionId: popup_session } = await cdp.send('Target.attachToTarget', { targetId: native.targetId, flatten: false });
        let message_id = 0;

        /*
         * popup_click(selector, label) -> send a pointer click to the real popup
         */
        async function popup_click(selector, label = '') {
            const point = await dashboard.waitForFunction(function ([selector, label]) {
                const panel = chrome.extension.getViews({ type: 'popup' })[0];
                if (panel) {
                    for (const button of panel.document.querySelectorAll(selector)) {
                        if (!button.disabled && (!label || button.textContent === label)) {
                            button.scrollIntoView({ block: 'nearest' });
                            const rect = button.getBoundingClientRect();
                            return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
                        }
                    }
                }
                return false;
            }, [selector, label], { polling: 70, timeout: 5000 });
            const bounds = await point.jsonValue();
            await point.dispose();
            for (const type of ['mousePressed', 'mouseReleased']) {
                await cdp.send('Target.sendMessageToTarget', { sessionId: popup_session, message: JSON.stringify({
                    id: ++message_id,
                    method: 'Input.dispatchMouseEvent',
                    params: { ...bounds, type, button: 'left', clickCount: 1 },
                }) });
            }
        }

        await popup_click('[aria-label="Next page"]');
        await dashboard.waitForFunction(function () {
            const panel = chrome.extension.getViews({ type: 'popup' })[0];
            return panel.document.querySelector('#tool-tool6');
        });
        assert.deepEqual(await dashboard.evaluate(function () {
            const panel = chrome.extension.getViews({ type: 'popup' })[0];
            return [panel.document.querySelectorAll('.tile').length, panel.document.querySelectorAll('.dock .tile').length,
                panel.innerWidth, panel.document.body.scrollWidth <= panel.innerWidth];
        }), [9, 3, 368, true]);
        await popup_click('#tool-tool6');
        await popup_click('button', 'Pin to bottom');
        await popup_click('.line > span:not(.icon)', 'Tool 17');
        await popup_click('.dock #tool-tool6');
        await popup_click('.back');
        await popup_click('[data-view=all]');
        assert.equal(await dashboard.evaluate(function () {
            const view = chrome.extension.getViews({ type: 'popup' })[0];
            const search = view.document.querySelector('input[type=search]');
            const count = view.document.querySelectorAll('.mini .icon').length;
            search.value = 'Tool 19';
            search.dispatchEvent(new view.Event('input'));
            return count;
        }), 16);
        await popup_click('#tool-tool19');
        await popup_click('.back');
        assert.equal(await dashboard.evaluate(function () {
            return chrome.extension.getViews({ type: 'popup' })[0].document.activeElement.id;
        }), 'tool-tool19');
        await popup_click('#pause');
        await popup_click('button', 'Pause all extensions');
        await popup_click('#pause', 'Resume all');
        await popup_click('button', 'Resume all extensions');
        await popup_click('#pause', 'Pause all');
        await popup_click('.back');
        await popup_click('[data-view=create]');
        await popup_click('#hide');
        await popup_click('button', 'Add to Moss');
        await popup_click('button', 'Turn on');
        await dashboard.waitForFunction(async function () {
            const data = await chrome.storage.local.get('scripts');
            for (const tool of Object.values(data.scripts)) {
                if (tool.code.includes('Hide comments') && tool.enabled) {
                    return true;
                }
            }
            return false;
        }, null, { polling: 100, timeout: 5000 });
        await dashboard.evaluate(function () { return chrome.runtime.sendMessage({ type: 'sync.wait' }); });
        assert.equal(await site.locator('section.comments').isVisible(), true);
        await site.reload();
        await site.locator('section.comments').waitFor({ state: 'hidden', timeout: 5000 });
        assert.equal(await site.locator('article').isVisible(), true);
        const other = await context.newPage();
        await other.goto(origin + '/recorder.html');
        await other.locator('input').fill('Synthetic unsaved text');
        await dashboard.evaluate(async function () {
            await chrome.storage.local.set({ settings: { 'general.on_switch': 'all' } });
            await chrome.runtime.sendMessage({ type: 'sync.wait' });
        });
        const switcher = await context.newPage();
        await switcher.goto(new URL('popup/popup.html', worker.url()).href);
        await switcher.locator('#pause').click();
        await switcher.getByText(/2 matching tabs/).waitFor({ timeout: 5000 });
        await switcher.getByRole('button', { name: 'Pause all without reloading' }).click();
        await dashboard.waitForFunction(async function () {
            return (await chrome.storage.local.get('moss_enabled')).moss_enabled === false;
        });
        await dashboard.evaluate(function () { return chrome.runtime.sendMessage({ type: 'sync.wait' }); });
        assert.equal(await other.locator('input').inputValue(), 'Synthetic unsaved text');
        assert.equal(await dashboard.evaluate(async function () {
            return (await chrome.storage.local.get('settings')).settings['general.on_switch'];
        }), 'all');
        await switcher.setViewportSize({ width: 320, height: 720 });
        await switcher.emulateMedia({ colorScheme: 'dark' });
        await switcher.evaluate(function () { document.documentElement.dir = 'rtl'; });
        await switcher.locator('[data-view=all]').click();
        const search = switcher.getByRole('searchbox');
        await search.click();
        await search.fill('Tool');
        await switcher.locator('#tool-tool0').waitFor();
        await switcher.getByRole('button', { name: 'Next page' }).click();
        await switcher.locator('#tool-tool0').waitFor({ state: 'detached' });
        assert.equal(await switcher.locator('#page-status').textContent(), 'Page 2 of 4');
        await switcher.getByRole('button', { name: 'Previous page' }).click();
        await switcher.locator('#tool-tool0').waitFor();
        await search.fill('Tool 19');
        const tile = switcher.locator('#tool-tool19');
        assert.match(await tile.locator('.icon img').getAttribute('src'), /^data:image\/svg/);
        assert.match(await tile.locator('.icon').textContent(), /^T/);
        await tile.click();
        await switcher.locator('.back').click();
        assert.equal(await search.inputValue(), 'Tool 19');
        assert.equal(await switcher.evaluate(function () {
            return matchMedia('(prefers-color-scheme: dark)').matches &&
                document.documentElement.scrollWidth <= innerWidth;
        }), true);
        await tile.click();
        await switcher.getByRole('button', { name: 'Unpin', exact: true }).click();
        await dashboard.waitForFunction(async function () {
            return !(await chrome.storage.local.get('launcher')).launcher.pins.includes('tool19');
        });
        await search.fill('Tool 19');
        await tile.click();
        await switcher.getByRole('button', { name: 'Pin to bottom', exact: true }).click();
        await dashboard.waitForFunction(async function () {
            return (await chrome.storage.local.get('launcher')).launcher.pins.includes('tool19');
        });
        await search.fill('Tool 7');
        await switcher.locator('#tool-tool7').click();
        const pin = switcher.getByRole('button', { name: 'Pin to bottom', exact: true });
        await pin.click();
        await switcher.getByRole('heading', { name: 'Replace a favorite' }).waitFor();
        await switcher.locator('.back').click();
        assert.equal(await dashboard.evaluate(async function () {
            return (await chrome.storage.local.get('launcher')).launcher.pins.includes('tool7');
        }), false);
        await pin.click();
        await switcher.getByRole('button', { name: 'Tool 19', exact: true }).click();
        await dashboard.waitForFunction(async function () {
            const pins = (await chrome.storage.local.get('launcher')).launcher.pins;
            return pins.length === 3 && pins.includes('tool7') && !pins.includes('tool19');
        });
        const resume = switcher.getByRole('button', { name: 'Resume all', exact: true });
        await resume.click();
        await switcher.getByRole('heading', { name: 'Resume all extensions?' }).waitFor();
        await switcher.locator('.back').click();
        assert.equal(await switcher.evaluate(function () { return document.activeElement.id; }), 'pause');
        assert.equal(await dashboard.evaluate(async function () {
            return (await chrome.storage.local.get('moss_enabled')).moss_enabled;
        }), false);
        await resume.click();
        await switcher.getByRole('button', { name: 'Resume all without reloading' }).click();
        await dashboard.waitForFunction(async function () {
            return (await chrome.storage.local.get('moss_enabled')).moss_enabled === true;
        });
        await switcher.waitForFunction(function () {
            return document.activeElement.id === 'pause' && document.activeElement.textContent === 'Pause all';
        }, null, { timeout: 5000 });
        assert.equal(await other.locator('input').inputValue(), 'Synthetic unsaved text');
        await switcher.getByRole('button', { name: 'Create', exact: true }).click();
        await switcher.getByRole('button', { name: /Hide something/ }).click();
        await switcher.getByText('Open a website to create this tool.').waitFor();
        await switcher.locator('.back').click();
        await switcher.getByRole('button', { name: /Hide something/ }).waitFor();
        await switcher.setViewportSize({ width: 640, height: 1000 });
        await switcher.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
        await switcher.evaluate(function () { return chrome.tabs.setZoom(2); });
        await switcher.waitForFunction(function () { return innerWidth === 320; });
        for (const destination of ['site', 'all', 'create']) {
            await switcher.locator('[data-view=' + destination + ']').click();
            const overflow = await switcher.evaluate(function () {
                const clipped = [];
                for (const control of document.querySelectorAll('header button, nav button, main button, main input')) {
                    const rect = control.getBoundingClientRect();
                    if (rect.width && (rect.left < 0 || rect.right > innerWidth)) {
                        clipped.push(control.textContent || control.getAttribute('aria-label'));
                    }
                }
                return clipped;
            });
            assert.deepEqual(overflow, [], destination);
        }
        assert.equal(await switcher.evaluate(function () {
            return matchMedia('(forced-colors: active)').matches;
        }), true);
        await switcher.locator('[data-view=all]').click();
        for (let attempt = 0; attempt < 24; attempt++) {
            await switcher.keyboard.press('Tab');
            if (await search.evaluate(function (input) { return document.activeElement === input; })) {
                break;
            }
        }
        assert.equal(await search.evaluate(function (input) { return document.activeElement === input; }), true);
        await switcher.keyboard.press('ControlOrMeta+a');
        await switcher.keyboard.type('Tool 19');
        await switcher.locator('#tool-tool19').waitFor();
        await switcher.getByRole('button', { name: 'Pause all', exact: true }).click();
        await switcher.getByRole('button', { name: 'Pause all without reloading' }).click();
        await dashboard.waitForFunction(async function () {
            return (await chrome.storage.local.get('moss_enabled')).moss_enabled === false;
        });
        const before_rollback = await dashboard.evaluate(async function () {
            const { settings, scripts, launcher } = await chrome.storage.local.get(['settings', 'scripts', 'launcher']);
            await chrome.storage.local.set({ settings: { ...settings, 'popup.layout': 'list', 'general.on_switch': 'nothing' } });
            return { scripts, launcher };
        });
        await dashboard.waitForFunction(async function () {
            return (await chrome.action.getPopup({})).endsWith('/popup/list.html');
        });
        await switcher.goto(new URL('popup/list.html', worker.url()).href);
        await switcher.locator('#off-banner').waitFor();
        assert.equal(await switcher.locator('#moss-enabled').isChecked(), false);
        await switcher.locator('#moss-enabled').click();
        await switcher.locator('#off-banner').waitFor({ state: 'hidden' });
        assert.deepEqual(await dashboard.evaluate(function () {
            return chrome.storage.local.get(['scripts', 'launcher']);
        }), before_rollback);
        assert.equal(await other.locator('input').inputValue(), 'Synthetic unsaved text');
    } finally {
        await context.close();
    }
}

/*
 * choose_starter(page, id) -> replace the open design, under More options
 */
async function choose_starter(page, id) {
    await page.evaluate(function () {
        document.getElementById('more').open = true;
        document.getElementById('restart').open = true;
    });
    await page.locator('#starter').selectOption(id);
}

/*
 * smoke_catalog_layout(temp) -> exercise the starter list offline in a narrow RTL viewport
 */
async function smoke_catalog_layout(temp) {
    const context = await launch(join(temp, 'layout-profile'), ROOT);
    try {
        const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
        const page = await context.newPage();
        await page.goto(new URL('studio/index.html', worker.url()).href);
        await page.setViewportSize({ width: 640, height: 1440 });
        await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
        await page.evaluate(function () { return chrome.tabs.setZoom(2); });
        await page.waitForFunction(function () { return innerWidth === 320; });
        await context.setOffline(true);
        await page.evaluate(function () { document.documentElement.dir = 'rtl'; });
        assert.equal(await page.evaluate(function () {
            return !navigator.onLine && document.documentElement.dir === 'rtl' &&
                matchMedia('(forced-colors: active)').matches;
        }), true);
        for (const id of Object.keys(TEMPLATES)) {
            await choose_starter(page, id);
            await page.locator('#preview button').first().waitFor();
            assert.equal(await page.evaluate(function () {
                return document.documentElement.scrollWidth <= innerWidth;
            }), true, id);
            assert.equal(await page.locator('#deliver').isEnabled(), true);
            await page.locator('#name').focus();
            await page.keyboard.press('Tab');
            assert.equal(await page.evaluate(function () { return document.activeElement.id; }) === 'label', id !== 'recorder');
            if (id === 'recorder') {
                assert.equal(await page.getByRole('button', { name: 'Record', exact: true }).isDisabled(), true);
                await page.getByText('Install the extension to record on your site.').waitFor();
                continue;
            }
            await page.locator('#preview form :is(input, textarea):enabled').evaluateAll(function (fields) {
                for (const field of fields) {
                    field.value = 'Sample text';
                }
            });
            const action = page.locator('#preview form button').first();
            await page.locator('#preview-place').focus();
            for (let attempt = 0; attempt < 12; attempt++) {
                await page.keyboard.press('Tab');
                if (await action.evaluate(function (button) { return document.activeElement === button; })) {
                    break;
                }
            }
            assert.equal(await action.evaluate(function (button) { return document.activeElement === button; }), true, id);
            await page.keyboard.press('Enter');
            if ((TEMPLATES[id].capabilities || []).includes('web')) {
                // This run is offline, so a web starter must say so instead of failing silently.
                await page.locator('#preview').getByText(/^Could not reach/).waitFor({ timeout: 5000 });
            } else {
                await page.locator('#preview form output:not(:empty)').waitFor({ timeout: 5000 });
            }
            assert.equal(await action.evaluate(function (button) { return document.activeElement === button; }), true, id);
        }
    } finally {
        await context.close();
    }
}

/*
 * smoke_studio(temp) -> exercise the Studio editor and run the downloaded popup
 */
async function smoke_studio(temp, origin) {
    const output = join(temp, 'studio-export');
    const context = await launch(join(temp, 'studio-profile'), ROOT);
    try {
        const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
        const dashboard = await context.newPage();
        await dashboard.goto(new URL('dashboard/index.html', worker.url()).href);
        const started = Date.now();
        await dashboard.getByRole('link', { name: 'New extension' }).click();
        await dashboard.locator('#new-extension').getByRole('button', { name: 'Cancel' }).click();
        await dashboard.locator('#preview').getByRole('button', { name: 'Count words' }).click();
        await dashboard.getByText('2 words', { exact: true }).waitFor({ timeout: 5000 });
        console.log('First fresh Studio preview in automation: ' + (Date.now() - started) + ' ms.');
        const future_file = join(temp, 'future-source.json');
        const future_bytes = Buffer.from('\uFEFF{\r\n  "version": 2, "name": "Future draft", "unknown": "café"\r\n}\r\n');
        await writeFile(future_file, future_bytes);
        await dashboard.locator('#file').setInputFiles(future_file);
        const future_dialog = dashboard.locator('#future-project');
        await future_dialog.waitFor();
        const copied = dashboard.waitForEvent('download');
        await future_dialog.getByRole('button', { name: 'Save a copy' }).click();
        assert.deepEqual(await readFile(await (await copied).path()), future_bytes);
        await dashboard.keyboard.press('Escape');
        assert.equal(await dashboard.getByLabel('Name', { exact: true }).inputValue(), 'Word counter');
        const trial = dashboard.locator('#preview input');
        await trial.fill('temporary preview input');
        await dashboard.locator('#preview').getByRole('button', { name: 'Count words' }).click();
        await dashboard.getByText('3 words', { exact: true }).waitFor();
        await dashboard.reload();
        assert.equal(await trial.inputValue(), 'hello moss');
        const label = dashboard.getByLabel('Button text', { exact: true });
        await label.fill('Check phrase');
        await label.blur();
        await dashboard.getByRole('button', { name: 'Check phrase' }).waitFor();
        await dashboard.getByRole('button', { name: 'Undo', exact: true }).click();
        await dashboard.locator('#preview').getByRole('button', { name: 'Count words' }).waitFor();
        await dashboard.getByRole('button', { name: 'Redo', exact: true }).click();
        await dashboard.getByRole('button', { name: 'Check phrase' }).waitFor();
        await dashboard.getByRole('button', { name: 'Undo', exact: true }).click();
        await dashboard.locator('#placement > summary').click();
        await dashboard.locator('#places input[value="toolbar"]').click();
        assert.equal(await dashboard.locator('#places input[value="toolbar"]').isChecked(), false);
        await dashboard.getByText(/Toolbar popup and Toolbar click share the extension icon/).waitFor();
        let sandbox;
        for (const frame of dashboard.frames()) {
            if (frame.url().endsWith('/sandbox.html')) {
                sandbox = frame;
            }
        }
        assert.equal(await sandbox.evaluate(function () {
            return new Promise(function (resolve) {
                const channel = new MessageChannel();
                channel.port1.onmessage = function () { resolve(false); };
                window.dispatchEvent(new MessageEvent('message', {
                    source: window, data: { kind: 'moss-studio-action', code: 'return "forged";' }, ports: [channel.port2],
                }));
                setTimeout(function () { channel.port1.close(); resolve(true); }, 350);
            });
        }), true);

        await dashboard.getByRole('button', { name: 'New extension' }).click();
        await dashboard.locator('[data-go=tool]').click();
        await dashboard.locator('[data-starter=popup]').click();
        await dashboard.getByLabel('Name', { exact: true }).fill('Second draft');
        await dashboard.getByLabel('Name', { exact: true }).blur();
        await dashboard.reload();
        assert.equal(await dashboard.getByLabel('Name', { exact: true }).inputValue(), 'Second draft');
        await dashboard.getByLabel('Extension', { exact: true }).selectOption('original');
        assert.equal(await dashboard.getByLabel('Name', { exact: true }).inputValue(), 'Word counter');
        await dashboard.locator('#layout > summary').click();
        await dashboard.getByRole('button', { name: 'Add text' }).click();
        await dashboard.locator('.saved-layouts > summary').click();
        await dashboard.getByRole('button', { name: 'Save current layout' }).click();
        await choose_starter(dashboard, 'panel');
        await dashboard.getByRole('button', { name: 'Apply layout' }).click();
        assert.equal(await dashboard.locator('#preview h1').innerText(), 'Text cleaner');
        await dashboard.locator('#preview').getByText('Add a short instruction.', { exact: true }).waitFor();
        await dashboard.getByRole('button', { name: 'Undo', exact: true }).click();
        assert.equal(await dashboard.locator('#preview').getByText('Add a short instruction.', { exact: true }).count(), 0);
        await choose_starter(dashboard, 'popup');
        await dashboard.getByLabel('Add a component or group').selectOption('instructions');
        await dashboard.getByRole('button', { name: 'Add part' }).click();
        await dashboard.locator('#preview').getByRole('button', { name: 'Help', exact: true }).click();
        await dashboard.getByRole('dialog').waitFor();
        await dashboard.keyboard.press('Escape');
        assert.equal(await dashboard.getByRole('dialog').count(), 0);
        assert.equal(await dashboard.evaluate(function () { return document.activeElement.textContent; }), 'Help');
        await dashboard.getByRole('checkbox', { name: /^Include Section/ }).check();
        await dashboard.getByRole('checkbox', { name: /^Include Help dialog/ }).check();
        await dashboard.getByLabel('Group name').fill('Reusable help');
        await dashboard.getByRole('button', { name: 'Save selected components' }).click();
        await dashboard.getByRole('button', { name: 'Insert saved group' }).click();
        assert.equal(await dashboard.locator('#preview').getByRole('button', { name: 'Help', exact: true }).count(), 2);
        await dashboard.getByRole('button', { name: 'Undo', exact: true }).click();
        assert.equal(await dashboard.locator('#preview').getByRole('button', { name: 'Help', exact: true }).count(), 1);
        await dashboard.getByLabel('Add a component or group').selectOption('confirmation');
        await dashboard.getByRole('button', { name: 'Add part' }).click();
        await dashboard.locator('#preview').getByRole('button', { name: 'Count words' }).press('Enter');
        await dashboard.getByRole('dialog', { name: 'Run this action?' }).waitFor();
        await dashboard.getByRole('button', { name: 'Continue', exact: true }).press('Enter');
        await dashboard.getByText('2 words', { exact: true }).waitFor();
        await dashboard.getByLabel('Add a component or group').selectOption('search');
        await dashboard.getByRole('button', { name: 'Add part' }).click();
        await dashboard.getByRole('searchbox', { name: 'Search items' }).fill('missing');
        await dashboard.getByText('No matching items.').waitFor();
        await dashboard.locator('#appearance > summary').click();
        await dashboard.getByLabel('Input control').selectOption('toggle');
        await dashboard.locator('#preview input[type="checkbox"]').check();
        await dashboard.locator('#preview').getByRole('button', { name: 'Count words' }).click();
        await dashboard.getByRole('button', { name: 'Continue', exact: true }).click();
        await dashboard.getByText('1 word', { exact: true }).waitFor();
        await dashboard.getByLabel('Add a component or group').selectOption('feedback');
        await dashboard.getByRole('button', { name: 'Add part' }).click();
        await dashboard.locator('#logic > summary').click();
        await dashboard.locator('#code').fill('await new Promise(function (resolve) { setTimeout(resolve, 650); }); return "Finished";');
        await dashboard.locator('#preview').getByRole('button', { name: 'Count words' }).click();
        await dashboard.getByRole('button', { name: 'Continue', exact: true }).click();
        await dashboard.getByRole('progressbar').waitFor({ state: 'visible' });
        await dashboard.getByText('Finished', { exact: true }).waitFor();
        await dashboard.getByRole('progressbar').waitFor({ state: 'hidden' });
        await dashboard.locator('#logic > summary').click();

        await dashboard.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
        await dashboard.setViewportSize({ width: 720, height: 800 });
        await dashboard.evaluate(function () { return chrome.tabs.setZoom(2); });
        await dashboard.waitForFunction(function () { return devicePixelRatio >= 2; });
        assert.equal(await dashboard.evaluate(function () { return document.documentElement.scrollWidth <= innerWidth; }), true);
        const long_label = 'Read the selected text and open its extended summary directly from the popup';
        await dashboard.getByLabel('Button text', { exact: true }).fill(long_label);
        await dashboard.getByLabel('Button text', { exact: true }).blur();
        const narrow_button = dashboard.locator('#preview').getByRole('button', { name: long_label });
        await narrow_button.waitFor();
        assert.equal(await narrow_button.evaluate(function (button) { return button.scrollWidth <= button.clientWidth; }), true);
        const field = dashboard.getByRole('searchbox', { name: 'Search items' });
        await field.focus();
        assert.equal(await field.evaluate(function (input) {
            const style = getComputedStyle(input);
            return style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2;
        }), true);
        await dashboard.evaluate(function () { return chrome.tabs.setZoom(1); });
        await dashboard.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' });
        await dashboard.setViewportSize({ width: 1100, height: 850 });
        await choose_starter(dashboard, 'popup');

        await dashboard.locator('#logic > summary').click();
        await dashboard.getByRole('button', { name: 'Add action' }).click();
        await dashboard.getByLabel('Toolbar popup action').selectOption({ label: 'New action' });
        await dashboard.locator('#preview').getByRole('button', { name: 'New action' }).click();
        await dashboard.locator('#preview output').getByText('hello moss', { exact: true }).waitFor();
        await dashboard.getByLabel('Toolbar popup action').selectOption('primary');
        await dashboard.getByLabel('Add a component or group').selectOption('action_button');
        await dashboard.getByRole('button', { name: 'Add part' }).click();
        await dashboard.locator('#preview').getByRole('button', { name: 'Run action', exact: true }).click();
        await dashboard.locator('#preview output').getByText('hello moss', { exact: true }).waitFor();
        await dashboard.getByRole('button', { name: 'Remove action', exact: true }).click();
        await dashboard.getByText(/Choose a different action for Run action/).waitFor();

        await choose_starter(dashboard, 'popup');
        await dashboard.locator('#logic > summary').click();

        await dashboard.locator('#logic > summary').click();
        for (const [code, result] of [
            ['const value = 1;\nconst broken = ;', /^Action line 2:/],
            ['while (true) {}', 'Action timed out.'],
            ['try { await fetch("https://example.test"); return "escaped"; } catch { return "network blocked"; }', 'network blocked'],
            ['return "<b>sample</b>";', '<b>sample</b>'],
        ]) {
            await dashboard.locator('#code').fill(code);
            await dashboard.locator('#preview').getByRole('button', { name: 'Count words' }).click();
            await dashboard.getByText(result, { exact: true }).waitFor({ timeout: 5000 });
        }
        assert.equal(await dashboard.locator('#preview output b').count(), 0);
        await dashboard.reload();
        assert.equal(await dashboard.locator('#code').inputValue(), 'return "<b>sample</b>";');
        await dashboard.locator('#more > summary').click();
        await dashboard.locator('#logic > summary').click();
        await dashboard.getByLabel('Expected result for the sample').fill('<b>sample</b>');
        await dashboard.getByRole('button', { name: 'Copy action task' }).click();
        await dashboard.getByText('Action task copied.', { exact: true }).waitFor();
        const marker = 'private-trial-32951';
        await dashboard.locator('#preview input').fill(marker);
        await dashboard.locator('#preview').getByRole('button', { name: 'Count words' }).click();
        await dashboard.getByText('<b>sample</b>', { exact: true }).waitFor();
        assert.equal(await dashboard.evaluate(function (value) {
            return localStorage.getItem('moss-studio-draft').includes(value);
        }, marker), false);
        const saved_source = dashboard.waitForEvent('download');
        await dashboard.locator('#files > summary').click();
        await dashboard.getByRole('button', { name: 'Download source' }).click();
        const saved_path = join(temp, 'saved-studio.json');
        await (await saved_source).saveAs(saved_path);
        assert.equal((await readFile(saved_path, 'utf8')).includes(marker), false);
        await dashboard.locator('#file').setInputFiles(saved_path);
        await dashboard.locator('#preview').getByRole('button', { name: 'Count words' }).click();
        await dashboard.getByText('<b>sample</b>', { exact: true }).waitFor();
        const pending = dashboard.waitForEvent('download');
        await dashboard.locator('#deliver').click();
        await dashboard.locator('#export').click();
        const archive = join(temp, 'studio.zip');
        await (await pending).saveAs(archive);
        execFileSync('unzip', ['-q', archive, '-d', output]);
        const project_download = dashboard.waitForEvent('download');
        await dashboard.locator('#deliver').click();
        await dashboard.getByRole('button', { name: 'Download project for developers' }).click();
        const project_archive = join(temp, 'studio-project.zip');
        const project = join(temp, 'studio-project');
        await (await project_download).saveAs(project_archive);
        execFileSync('unzip', ['-q', project_archive, '-d', project]);
        const project_build = join(temp, 'studio-project-build');
        build(join(project, 'moss.json'), project_build);
        for (const file of ['popup.html', 'view.js', 'view.css']) {
            assert.deepEqual(await readFile(join(output, file)), await readFile(join(project_build, file)));
        }
        // The ready-made download also carries the extension's icon; the rest is the same.
        const exported = JSON.parse(await readFile(join(output, 'manifest.json'), 'utf8'));
        assert.deepEqual((await readFile(join(output, exported.icons[128]))).subarray(1, 4).toString(), 'PNG');
        delete exported.icons;
        delete exported.action.default_icon;
        assert.deepEqual(exported, JSON.parse(await readFile(join(project_build, 'manifest.json'), 'utf8')));

        await dashboard.locator('#placement > summary').click();
        await dashboard.locator('#places input[value="page"]').check();
        await dashboard.locator('#apply-places').click();
        await dashboard.locator('#scope').fill('http://127.0.0.1/*');
        await dashboard.locator('#scope').blur();
        const script_file = dashboard.waitForEvent('download');
        await dashboard.locator('#deliver').click();
        await dashboard.locator('#export-moss').click();
        const script_path = join(temp, 'studio-page.moss');
        await (await script_file).saveAs(script_path);
        for (const path of [archive, project_archive, script_path]) {
            assert.equal((await readFile(path)).includes(marker), false);
        }
        const settings = await context.newPage();
        await settings.goto('chrome://extensions/?id=' + new URL(worker.url()).hostname);
        await settings.locator('#allow-user-scripts cr-toggle').click();
        await dashboard.goto(new URL('dashboard/index.html', worker.url()).href);
        await dashboard.locator('#import-file').setInputFiles(script_path);
        await dashboard.waitForFunction(function () {
            const code = document.querySelector('#code');
            return code !== null && code.value.includes('moss-studio-view');
        });
        await dashboard.locator('#enabled').check();
        await dashboard.evaluate(function () { return chrome.runtime.sendMessage({ type: 'sync.wait' }); });
        const fixture = await context.newPage();
        await fixture.goto(origin + '/smoke.html');
        await fixture.locator('moss-studio-view').waitFor({ state: 'attached', timeout: 5000 });
        const cdp = await context.newCDPSession(fixture);
        await fixture.addStyleTag({ content: 'button { display:none !important; color:red !important; }' });
        assert.equal(await recorder_eval(cdp, 'function () { return getComputedStyle(this.querySelector("button")).display !== "none"; }'), true);
        assert.equal(await recorder_control(cdp, 'Hide panel'), true);
        assert.equal(await recorder_eval(cdp, 'function () { return this.querySelector("main").hidden; }'), true);
        assert.equal(await recorder_control(cdp, 'Show panel'), true);
        assert.equal(await recorder_control(cdp, 'Count words'), true);

    } finally {
        await context.close();
    }
    const fresh = await launch(join(temp, 'studio-export-profile'), output);
    try {
        const popup = await fresh.newPage();
        await popup.goto('chrome://extensions');
        const id = await popup.locator('extensions-item').first().getAttribute('id');
        await popup.goto('chrome-extension://' + id + '/popup.html');
        await popup.getByRole('button', { name: 'Count words' }).click();
        await popup.getByText('<b>sample</b>', { exact: true }).waitFor({ timeout: 5000 });
    } finally {
        await fresh.close();
    }
}

/*
 * smoke_companion(temp, origin) -> test standalone cross-origin handoff and tab ownership
 */
async function smoke_companion(temp, origin) {
    const output = join(temp, 'companion-export');
    build('tests/fixtures/userscripts/companion.user.js', output);
    const context = await launch(join(temp, 'companion-profile'), output);
    try {
        const parent = context.pages()[0];
        await parent.goto(origin + '/smoke.html');
        const pending = context.waitForEvent('page');
        await parent.getByRole('button', { name: 'Open companion' }).click();
        const child = await pending;
        await child.getByText('Handoff received', { exact: true }).waitFor({ timeout: 5000 });
        assert.equal(new URL(child.url()).hostname, 'localhost');
        const expected = process.env.MOSS_EXPECT_NATIVE_SPLIT ? 'split' : null;
        await parent.getByText(expected ? 'split:true' : /^(window|split):true$/).waitFor();

        const unrelated = await context.newPage();
        await unrelated.goto(child.url());
        await unrelated.getByText('No companion data', { exact: true }).waitFor();
        await child.goto(origin + '/smoke.html');
        await child.getByText('No companion data', { exact: true }).waitFor();
        await parent.getByRole('button', { name: 'Close companion' }).click();
        await parent.getByText('Closed:true', { exact: true }).waitFor();
        assert.equal(child.isClosed(), true);
        assert.equal(unrelated.isClosed(), false);
        const host = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
        const native_split = await host.evaluate(function () { return typeof chrome.tabs.createSplit === 'function'; });
        if (native_split) {
            const pending_split = context.waitForEvent('page');
            await parent.getByRole('button', { name: 'Open native split' }).click();
            const split_page = await pending_split;
            await split_page.getByText('Handoff received', { exact: true }).waitFor();
            await parent.getByText('split:true', { exact: true }).waitFor();
            await parent.getByRole('button', { name: 'Close companion' }).click();
            await parent.getByText('Closed:true', { exact: true }).waitFor();
            assert.equal(split_page.isClosed(), true);
        } else {
            assert.equal(expected, null);
            await parent.getByRole('button', { name: 'Open native split' }).click();
            await parent.getByText(/Native split view requires a browser/).waitFor();
        }

    } finally {
        await context.close();
    }
}

/*
 * smoke_device(temp, origin) -> check browser emulation and desktop restoration
 */
async function smoke_device(temp, origin) {
    const output = join(temp, 'device-export');
    build('tests/fixtures/userscripts/device.user.js', output);
    const context = await launch(join(temp, 'device-profile'), output);
    try {
        const page = context.pages()[0];
        await page.goto(origin + '/smoke.html');
        await page.getByText('desktop', { exact: true }).waitFor({ timeout: 5000 });
        await page.getByRole('button', { name: 'Mobile portrait' }).click();
        await page.getByText('mobile:390:844:5', { exact: true }).waitFor({ timeout: 5000 });
        const independent = await context.newPage();
        await independent.goto(origin + '/smoke.html');
        await independent.getByText('desktop', { exact: true }).waitFor({ timeout: 5000 });
        await page.getByRole('button', { name: 'Tablet landscape' }).click();
        await page.getByText('tablet:1180:820:5', { exact: true }).waitFor({ timeout: 5000 });
        await page.getByRole('button', { name: 'Restore desktop' }).click();
        await page.getByText('desktop', { exact: true }).waitFor({ timeout: 5000 });
        assert.notEqual(await page.evaluate(function () { return screen.width; }), 1180);
    } finally {
        await context.close();
    }
}

/*
 * smoke_device_manager(temp, origin) -> check manager grants and release on disabling a script
 */
async function smoke_device_manager(temp, origin) {
    const context = await launch(join(temp, 'device-manager-profile'), ROOT);
    try {
        const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
        const id = new URL(worker.url()).hostname;
        const settings = await context.newPage();
        await settings.goto('chrome://extensions/?id=' + id);
        await settings.locator('#allow-user-scripts cr-toggle').click();
        const dashboard = await context.newPage();
        await dashboard.goto(new URL('dashboard/index.html', worker.url()).href);
        await dashboard.locator('.folder').first().waitFor(); // Home is ready
        await dashboard.locator('#import-file').setInputFiles(join(ROOT, 'tests/fixtures/userscripts/device.user.js'));
        await dashboard.locator('#item').waitFor();
        await dashboard.waitForFunction(function () {
            const code = document.querySelector('#code');
            return code !== null && code.value.includes('Moss device smoke fixture');
        });
        await dashboard.locator('#enabled').check();
        await dashboard.evaluate(function () { return chrome.runtime.sendMessage({ type: 'sync.wait' }); });
        const page = await context.newPage();
        await page.goto(origin + '/smoke.html');
        await page.getByText('desktop', { exact: true }).waitFor({ timeout: 5000 });
        await page.getByRole('button', { name: 'Mobile portrait' }).click();
        await page.getByText('mobile:390:844:5', { exact: true }).waitFor({ timeout: 5000 });
        await dashboard.locator('#enabled').uncheck();
        await dashboard.evaluate(function () { return chrome.runtime.sendMessage({ type: 'sync.wait' }); });
        await page.waitForFunction(function () { return navigator.maxTouchPoints !== 5; });
    } finally {
        await context.close();
    }
}

/*
 * recorder_control(cdp, name) -> invoke a control in the closed recorder panel
 */
async function recorder_control(cdp, name) {
    return recorder_eval(cdp, 'function (name) { for (const button of this.querySelectorAll("button")) { if (button.textContent === name && !button.disabled) { button.click(); return true; } } return false; }', name);
}

/*
 * recorder_eval(cdp, source, value) -> run a fixture operation on the closed recorder shadow root
 */
async function recorder_eval(cdp, source, value) {
    const { root } = await cdp.send('DOM.getDocument');
    const host = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: 'moss-studio-view' });
    const info = await cdp.send('DOM.describeNode', { nodeId: host.nodeId, depth: 1, pierce: true });
    const shadow = await cdp.send('DOM.resolveNode', { backendNodeId: info.node.shadowRoots[0].backendNodeId });
    const result = await cdp.send('Runtime.callFunctionOn', {
        objectId: shadow.object.objectId,
        functionDeclaration: source,
        arguments: value === undefined ? [] : [{ value }],
        returnByValue: true,
    });
    return result.result.value;
}

/*
 * smoke_recorder(temp, origin) -> save a trusted click and play it after reload
 */
async function smoke_recorder(temp, origin) {
    const input = join(temp, 'recorder.json');
    const output = join(temp, 'recorder-export');
    await writeFile(input, JSON.stringify({ ...RECORDER_STARTER, scope: 'http://127.0.0.1/*' }));
    build(input, output);
    const context = await launch(join(temp, 'recorder-profile'), output);
    try {
        const page = context.pages()[0];
        const cdp = await context.newCDPSession(page);
        await page.goto(origin + '/recorder.html');
        await page.locator('moss-studio-view').waitFor({ state: 'attached' });
        /*
         * press(name) -> reach the named recorder control by Tab and activate it
         */
        async function press(name) {
            // A control can be off until the last playback has ended, so keep going for a while.
            const until = Date.now() + 20e3;
            while (Date.now() < until) {
                await page.keyboard.press('Tab');
                const label = await recorder_eval(cdp, 'function () { return this.activeElement && this.activeElement.textContent; }');
                if (label === name) {
                    await page.keyboard.press('Enter');
                    return;
                }
            }
            throw new Error('Could not reach recorder control by Tab: ' + name);
        }
        await press('Record');
        const protected_field = page.getByLabel('Fixture private field');
        await protected_field.click();
        await protected_field.pressSequentially('synthetic test input');
        await page.getByRole('button', { name: 'Fixture click' }).click();
        assert.equal(await recorder_eval(cdp, 'function () { return this.querySelectorAll("ol > li").length; }'), 1);
        await page.keyboard.press('Escape');
        for (let attempt = 0; attempt < 30; attempt++) {
            const state = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
            if (count_text(state.root, 'Recording saved.')) {
                break;
            }
            await new Promise(function (resolve) { setTimeout(resolve, 40); });
        }
        await page.reload();
        await page.locator('moss-studio-view').waitFor({ state: 'attached' });
        await press('More steps');
        await press('Add pause');
        await press('Wait for page');
        await press('Move up');
        await press('Remove');
        await press('Undo step edit');
        assert.equal(await recorder_eval(cdp, 'function () { return this.querySelectorAll("ol > li").length; }'), 3);
        const viewport = await page.evaluate(function () { return { width: innerWidth, height: innerHeight }; });
        await page.setViewportSize({ width: viewport.width - 70, height: viewport.height });
        await press('Play');
        assert.equal(await recorder_eval(cdp, 'function () { return this.querySelector("output").textContent; }'),
            'Restore the recorded viewport size before playing.');
        await page.setViewportSize(viewport);
        await press('Wait for URL change');
        await press('Play');
        let message;
        for (let i = 0; i < 70; i++) {
            message = await recorder_eval(cdp, 'function () { return this.querySelector("output").textContent; }');
            if (message.includes('timed out')) {
                break;
            }
            await new Promise(function (resolve) { setTimeout(resolve, 100); });
        }
        assert.match(message, /Wait timed out/);
        await press('Undo step edit');
        await press('Play');
        await page.keyboard.press('Escape');
        assert.match(await recorder_eval(cdp, 'function () { return this.querySelector("output").textContent; }'), /Playback stopped/);
        await press('Play');
        await page.getByText('Click counted', { exact: true }).waitFor({ timeout: 5000 });
        await page.locator('button').first().evaluate(function (button) {
            const field = document.querySelector('input');
            const bounds = button.getBoundingClientRect();
            field.style.cssText = 'position:fixed;left:' + bounds.left + 'px;top:' + bounds.top + 'px;width:' +
                bounds.width + 'px;height:' + bounds.height + 'px;z-index:1000';
            button.remove();
        });
        await press('Play');
        for (let i = 0; i < 50; i++) {
            message = await recorder_eval(cdp, 'function () { return this.querySelector("output").textContent; }');
            if (message.includes('unsupported target')) {
                break;
            }
            await new Promise(function (resolve) { setTimeout(resolve, 100); });
        }
        assert.match(message, /unsupported target/);
    } finally {
        await context.close();
    }
}

/*
 * smoke_recorder_navigation(temp, origin) -> resume once after a real same-site navigation
 */
async function smoke_recorder_navigation(temp, origin) {
    const input = join(temp, 'navigation.json');
    const output = join(temp, 'navigation-export');
    await writeFile(input, JSON.stringify({
        ...RECORDER_STARTER, scope: 'http://127.0.0.1/*', places: ['page', 'panel'],
    }));
    build(input, output);
    const context = await launch(join(temp, 'navigation-profile'), output);
    try {
        const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
        const page = context.pages()[0];
        await page.goto(origin + '/navigate.html');
        await page.locator('moss-studio-view').waitFor({ state: 'attached' });
        const { tab_id } = await worker.evaluate(async function (address) {
            const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
            const url = new URL(address);
            const key = 'studio_recording:' + url.origin + url.pathname;
            await chrome.storage.local.set({ [key]: {
                width: active.width, height: active.height,
                steps: [
                    { x: 50, y: 25, delay: 0 },
                    { type: 'navigation', target: url.origin + '/arrive.html' },
                    { x: 50, y: 25, delay: 0 },
                ],
            } });
            return { tab_id: active.id };
        }, page.url());
        const dimensions = await page.evaluate(function () { return { width: innerWidth, height: innerHeight }; });
        await worker.evaluate(async function (viewport) {
            const saved = await chrome.storage.local.get(null);
            for (const [key, value] of Object.entries(saved)) {
                if (key.startsWith('studio_recording:')) {
                    await chrome.storage.local.set({ [key]: { ...value, ...viewport } });
                }
            }
        }, dimensions);
        await page.reload();
        await page.locator('moss-studio-view').waitFor({ state: 'attached' });
        const panel = await context.newPage();
        await panel.goto(new URL('panel.html', worker.url()).href);
        await page.bringToFront();
        await panel.getByRole('button', { name: 'Play', exact: true }).evaluate(function (button) { button.click(); });
        await page.waitForURL(origin + '/arrive.html');
        await page.getByText('Arrived 1', { exact: true }).waitFor();
        assert.equal(await worker.evaluate(async function (id) {
            return Object.hasOwn(await chrome.storage.session.get(null), 'studio-recording-job:' + id);
        }, tab_id), false);
        await page.reload();
        await page.getByText('Arrived 0', { exact: true }).waitFor();
    } finally {
        await context.close();
    }
}

/*
 * smoke_studio_preferences(temp) -> keep live views in sync using extension storage
 */
async function smoke_studio_preferences(temp) {
    const input = join(temp, 'studio-preferences.json');
    const output = join(temp, 'studio-preferences');
    await writeFile(input, JSON.stringify({
        ...STARTER, places: ['popup', 'options', 'panel', 'alarm'], field_type: 'choice',
        choices: ['hello moss', 'saved text choice'],
    }));
    build(input, output);
    const context = await launch(join(temp, 'studio-preferences-profile'), output);
    try {
        const page = context.pages()[0];
        await page.goto('chrome://extensions');
        const id = await page.locator('extensions-item').first().getAttribute('id');
        const popup = await context.newPage();
        const options = await context.newPage();
        const base = 'chrome-extension://' + id + '/';
        await popup.goto(base + 'popup.html');
        await options.goto(base + 'options.html');
        await popup.evaluate(function () {
            globalThis.preference_changes = 0;
            chrome.storage.onChanged.addListener(function (changes) {
                if (changes.sample) {
                    globalThis.preference_changes++;
                }
            });
        });
        const internals = await context.newPage();
        await internals.goto('chrome://serviceworker-internals/');
        const row = internals.locator('.serviceworker-item:has-text(' + JSON.stringify(base.slice(0, -1)) + ')');
        await row.getByRole('button', { name: 'Stop', exact: true }).click();
        await row.getByText('STOPPED', { exact: false }).first().waitFor();
        await options.getByLabel('Text').selectOption('saved text choice');
        await options.getByRole('button', { name: 'Count words' }).click();
        await options.getByText('3 words', { exact: true }).waitFor({ timeout: 5000 });
        await popup.waitForFunction(function () {
            return document.querySelector('select').value === 'saved text choice';
        });
        assert.equal(await popup.evaluate(function () { return globalThis.preference_changes; }), 1);
        await popup.reload();
        await popup.waitForFunction(function () {
            const input = document.querySelector('select');
            return input && input.value === 'saved text choice';
        });
    } finally {
        await context.close();
    }
}

/*
 * select_with_menu(page, text) -> invoke the extension item in Chromium's native menu
 */
async function select_with_menu(page, text) {
    await page.bringToFront();
    await page.locator('#sample').evaluate(function (element, value) {
        element.tabIndex = 0;
        element.textContent = value;
        element.focus();
        window.getSelection().selectAllChildren(element);
    }, text);
    const tool = join(ROOT, 'tools/browser-keys.py');
    execFileSync('python3', [tool, 'Shift_L', 'F10']);
    await new Promise(function (resolve) { setTimeout(resolve, 350); });
    for (const key of ['End', 'Up', 'Return']) {
        execFileSync('python3', [tool, key]);
    }
}

/*
 * smoke_modern_collector(temp, origin) -> save identical quotes and undo one after reopening
 */
async function smoke_modern_collector(temp, origin) {
    const input = join(temp, 'modern.json');
    const output = join(temp, 'modern');
    const profile = join(temp, 'modern-profile');
    await writeFile(input, JSON.stringify(template_source('collector', STARTER)));
    build(input, output);
    let context = await launch(profile, output);
    try {
        const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
        const base = 'chrome-extension://' + new URL(worker.url()).hostname;
        const fixture = context.pages()[0];
        await fixture.goto(origin + '/smoke.html');
        const outbound = [];
        context.on('request', function (request) {
            if (/^https?:/.test(request.url()) && !request.url().startsWith(origin)) {
                outbound.push(request.url());
            }
        });
        const panel = await context.newPage();
        await panel.goto(base + '/panel.html');
        for (const count of [1, 2]) {
            await select_with_menu(fixture, 'A repeated quote');
            await panel.getByText(count + ' saved', { exact: true }).waitFor({ timeout: 5000 });
        }
        await panel.waitForFunction(async function () {
            return await chrome.action.getBadgeText({}) === '2';
        });
        assert.deepEqual(outbound, []);
        const backup = join(temp, 'collection.json');
        const download = panel.waitForEvent('download');
        await panel.getByRole('button', { name: 'Download selections' }).click();
        await (await download).saveAs(backup);
        const before = await panel.evaluate(function () { return chrome.storage.local.get(null); });
        panel.once('dialog', function (dialog) { dialog.dismiss(); });
        await panel.getByLabel('Restore selections').setInputFiles(backup);
        await panel.waitForFunction(function () { return !document.querySelector('input[type=file]').value; });
        assert.deepEqual(await panel.evaluate(function () { return chrome.storage.local.get(null); }), before);
        await panel.close();
        const reopened = await context.newPage();
        await reopened.goto(base + '/panel.html');
        await reopened.getByRole('button', { name: 'Undo selection 2' }).click();
        await reopened.getByText('1 saved', { exact: true }).waitFor({ timeout: 5000 });
        await context.close();
        context = await launch(profile, output);
        const restored = await context.newPage();
        await restored.goto(base + '/panel.html');
        await restored.getByText('A repeated quote').waitFor({ timeout: 5000 });
        await restored.getByText('1 saved', { exact: true }).waitFor({ timeout: 5000 });
        restored.once('dialog', function (dialog) { dialog.accept(); });
        await restored.getByLabel('Restore selections').setInputFiles(backup);
        await restored.getByText('2 saved', { exact: true }).waitFor({ timeout: 5000 });
    } finally {
        await context.close();
    }
}

/*
 * smoke_studio_catalog(temp, origin) -> exercise collector shortcuts and an offscreen parser
 */
async function smoke_studio_catalog(temp, origin) {
    const input = join(temp, 'catalog.json');
    const output = join(temp, 'catalog-export');
    const fixtures = JSON.parse(await readFile(join(ROOT, 'tests/fixtures/studio-collection.json')));
    const spec = fixtures.fixtures.legacy;
    spec.capabilities.push('html', 'download', 'image_rule');
    spec.image_url = origin + '/blocked.svg';
    spec.actions.push({ id: 'download', label: 'Try download', code: 'return await studio.download(input.text);' });
    spec.layout = [
        { id: 'heading', type: 'heading' }, { id: 'field', type: 'field' },
        { id: 'action', type: 'button' }, { id: 'result', type: 'result' },
        { id: 'download', type: 'action_button', text: 'Try download', action: 'download' },
    ];
    spec.actions.push({ id: 'parse', label: 'Read title', code: 'return await studio.title("<title>Local sample title</title>");' });
    spec.places.push('newtab');
    spec.bindings.newtab = 'parse';
    await writeFile(input, JSON.stringify(spec));
    build(input, output);
    const context = await launch(join(temp, 'catalog-profile'), output);
    try {
        const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
        const base = 'chrome-extension://' + new URL(worker.url()).hostname;
        const fixture = context.pages()[0];
        await fixture.goto(origin + '/smoke.html');
        for (const [url, expected] of [[spec.image_url, false], [origin + '/allowed.svg', true]]) {
            const loaded = await fixture.evaluate(async function (address) {
                const image = new Image();
                return new Promise(function (resolve) {
                    image.onload = function () { resolve(true); };
                    image.onerror = function () { resolve(false); };
                    image.src = address;
                });
            }, url);
            assert.equal(loaded, expected);
        }
        const view = await context.newPage();
        await view.goto(base + '/popup.html');
        await select_and_save(fixture, 'A modular extension');
        await fixture.locator('moss-studio-toast').waitFor({ state: 'attached', timeout: 5000 });
        const toast_cdp = await context.newCDPSession(fixture);
        const toast = await toast_cdp.send('DOM.getDocument', { depth: -1, pierce: true });
        assert.equal(count_text(toast.root, 'Selection saved'), 1);
        await toast_cdp.detach();
        await fixture.locator('moss-studio-toast').waitFor({ state: 'detached', timeout: 5000 });
        await select_with_menu(fixture, 'Saved through the context menu');
        await fixture.locator('moss-studio-toast').waitFor({ state: 'attached', timeout: 5000 });
        await view.bringToFront();
        await view.getByRole('button', { name: 'Open side panel' }).click();
        await view.waitForFunction(async function () {
            const contexts = await chrome.runtime.getContexts({ contextTypes: ['SIDE_PANEL'] });
            return contexts.length === 1;
        }, undefined, { timeout: 5000 });
        const panel = await context.newPage();
        await panel.goto(base + '/panel.html');
        await panel.getByRole('button', { name: 'Show saved selections' }).click();
        await panel.getByText(/Saved through the context menu/).waitFor({ timeout: 5000 });
        await view.getByRole('button', { name: 'Show saved selections' }).click();
        await view.getByText(/A modular extension/).waitFor({ timeout: 5000 });
        assert.equal(await view.evaluate(function () {
            return chrome.permissions.contains({ permissions: ['downloads'] });
        }), false);
        await view.getByRole('button', { name: 'Try download' }).click();
        await view.getByText('Open an extension view and choose Allow downloads.').waitFor();
        await view.getByText(/A modular extension/).waitFor();
        const newtab = await context.newPage();
        await newtab.goto('chrome://newtab');
        await newtab.getByRole('button', { name: 'Read title' }).click();
        await newtab.getByText('Local sample title', { exact: true }).waitFor({ timeout: 5000 });
        await view.goto(base + '/options.html');
        const clear = view.getByRole('button', { name: 'Clear saved selections' });
        view.once('dialog', function (dialog) { dialog.dismiss(); });
        await clear.click();
        await view.getByText('Clear cancelled.').waitFor();
        assert.equal(await view.evaluate(async function () {
            return (await chrome.storage.local.get('studio_entries')).studio_entries.length;
        }), 2);
        view.once('dialog', function (dialog) { dialog.accept(); });
        await clear.click();
        await view.getByText('Selection list cleared', { exact: true }).waitFor();
        await view.goto(base + '/popup.html');
        await view.getByRole('button', { name: 'Show saved selections' }).click();
        await view.getByText('No saved selections.', { exact: true }).waitFor();
    } finally {
        await context.close();
    }
}

/*
 * smoke_studio_connections(temp) -> test matching website requests and a missing native host
 */
async function smoke_studio_connections(temp) {
    const input = join(temp, 'connections.json');
    const output = join(temp, 'connections-export');
    const source = {
        ...STARTER, capabilities: ['external', 'native'],
        external_origin: 'https://trusted.example.test', native_host: 'org.moss.uninstalled_companion',
        actions: [{ id: 'external-echo', label: 'Echo', code: 'return input.text;' }],
        bindings: { external: 'external-echo' }, code: 'return await studio.native(input.text);',
    };
    await writeFile(input, JSON.stringify(source));
    build(input, output);
    const context = await launch(join(temp, 'connections-profile'), output);
    try {
        const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
        const id = new URL(worker.url()).hostname;
        await context.route('https://*.example.test/**', function (route) {
            return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Local fixture</title>' });
        });
        const page = context.pages()[0];
        await page.goto('https://trusted.example.test/');
        const answer = await page.evaluate(function (destination) {
            return chrome.runtime.sendMessage(destination, { type: 'moss-studio-action', text: 'Trusted fixture' });
        }, id);
        assert.deepEqual(answer, { ok: true, value: 'Trusted fixture' });
        const bad = await page.evaluate(async function (destination) {
            try {
                return await chrome.runtime.sendMessage(destination, { type: 'moss-studio-action', text: ['ผิด'] });
            } catch (error) {
                return null;
            }
        }, id);
        assert.ok(!bad);
        await page.goto('https://untrusted.example.test/');
        const denied = await page.evaluate(async function (destination) {
            try {
                return await chrome.runtime.sendMessage(destination, { type: 'moss-studio-action', text: 'Denied' });
            } catch (error) {
                return null;
            }
        }, id);
        assert.ok(!denied);
        await page.goto('chrome-extension://' + id + '/popup.html');
        await page.getByRole('button', { name: 'Count words' }).click();
        await page.getByText(/Native companion org.moss.uninstalled_companion could not respond/).waitFor();
    } finally {
        await context.close();
    }
}

/*
 * smoke_studio_alarm(temp) -> observe a scheduled Studio action waking its worker
 */
async function smoke_studio_alarm(temp) {
    const input = join(temp, 'scheduled.json');
    const output = join(temp, 'scheduled-export');
    const source = template_source('alarm', STARTER);
    source.places.push('popup');
    await writeFile(input, JSON.stringify(source));
    build(input, output);
    const context = await launch(join(temp, 'scheduled-profile'), output);
    try {
        const service = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
        const base = 'chrome-extension://' + new URL(service.url()).hostname;
        const popup = await context.newPage();
        await popup.goto(base + '/popup.html');
        const internals = await context.newPage();
        await internals.goto('chrome://serviceworker-internals/');
        const row = internals.locator('.serviceworker-item:has-text(' + JSON.stringify(base) + ')');
        await service.evaluate(async function () {
            await chrome.alarms.create('studio-action', { when: Date.now() + 3500 });
        });
        await row.getByRole('button', { name: 'Stop', exact: true }).click();
        await row.getByText('STOPPED', { exact: false }).first().waitFor();
        await popup.waitForFunction(async function () {
            const state = await chrome.storage.local.get('studio_last_run');
            return state.studio_last_run && state.studio_last_run.value === 'Scheduled check completed';
        }, undefined, { timeout: 38000 });
    } finally {
        await context.close();
    }
}

/*
 * activate_visual_recorder(cdp, label, device) -> wait for controls to finish loading
 */
async function activate_visual_recorder(cdp, label, device = '') {
    for (let attempt = 0; attempt < 40; attempt++) {
        const ready = await recorder_eval(cdp, 'function (values) { for (const button of this.querySelectorAll("button")) { if (button.textContent === values.label && !button.disabled) { if (values.device) { this.querySelector("select").value = values.device; } button.click(); return true; } } return false; }', { label, device });
        if (ready) {
            return;
        }
        await new Promise(function (resolve) { setTimeout(resolve, 60); });
    }
    throw new Error('Recorder control did not become ready: ' + label);
}

/*
 * recorder_status(cdp, wanted) -> what the recorder says, once it says that or after 4 seconds
 */
async function recorder_status(cdp, wanted) {
    let text = '';
    for (let i = 0; i < 40; i++) {
        text = await recorder_eval(cdp, 'function () { return this.querySelector("output").textContent; }');
        if (text === wanted) {
            break;
        }
        await new Promise(function (resolve) { setTimeout(resolve, 100); });
    }
    return text;
}

/*
 * smoke_visual_automation(temp, origin) -> exercise the recorder's opt-in browser adapters
 */
async function smoke_visual_automation(temp, origin) {
    const input = join(temp, 'visual-automation.json');
    const output = join(temp, 'visual-automation');
    const destination = new URL('/arrive.html', origin);
    destination.hostname = 'localhost';
    const source = {
        ...RECORDER_STARTER, scope: 'http://127.0.0.1/*',
        automation: { device: true, companion: destination.href, note: 'Fixture note' },
        code: 'const step = JSON.parse(input.text); return location.hostname !== "localhost" || step.note === "Fixture note";',
    };
    await writeFile(input, JSON.stringify(source));
    build(input, output);
    const context = await launch(join(temp, 'visual-automation-profile'), output);
    try {
        const host = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
        const page = context.pages()[0];
        await page.goto(origin + '/navigate.html');
        await page.locator('moss-studio-view').waitFor({ state: 'attached' });
        const cdp = await context.newCDPSession(page);
        await activate_visual_recorder(cdp, 'Apply device', 'mobile');
        await page.waitForFunction(function () { return screen.width === 390 && navigator.maxTouchPoints === 5; });
        await page.locator('moss-studio-view').waitFor({ state: 'attached' });
        await activate_visual_recorder(cdp, 'Apply device', 'desktop');
        await page.waitForFunction(function () { return navigator.maxTouchPoints !== 5; });
        await page.locator('moss-studio-view').waitFor({ state: 'attached' });
        const pending = context.waitForEvent('page');
        await activate_visual_recorder(cdp, 'Open companion to record');
        const child = await pending;
        await child.waitForURL(destination.href);
        await child.locator('moss-studio-view').waitFor({ state: 'attached' });
        const child_size = await child.evaluate(function () { return { width: innerWidth, height: innerHeight }; });
        // Chrome's debugging bar takes 56 pixels and goes away about five seconds after the device
        // view. Measuring while it was still there made this check fail now and then. When it is
        // gone already, the height does not change any more.
        const with_bar = await page.evaluate(function () { return innerHeight; });
        await page.waitForFunction(function (height) { return innerHeight > height; }, with_bar, { timeout: 8000 }).catch(function () {});
        const parent_size = await page.evaluate(function () { return { width: innerWidth, height: innerHeight }; });
        console.log('     Recorder sizes ' + JSON.stringify({ parent_size, child_size }));
        await host.evaluate(async function (setup) {
            const storage = {};
            for (const [address, size, steps] of setup) {
                const url = new URL(address);
                storage['studio_recording:' + url.origin + url.pathname] = { ...size, steps };
            }
            await chrome.storage.local.set(storage);
        }, [[destination.href, child_size, [{ x: 50, y: 25, delay: 0 }]],
            [page.url(), { ...parent_size, height: parent_size.height + 56 }, [{ type: 'companion' }]]]);
        await activate_visual_recorder(cdp, 'Close companion');
        await child.waitForEvent('close');
        await page.reload();
        await page.locator('moss-studio-view').waitFor({ state: 'attached' });

        // A window that is 56 pixels lower than when it was recorded, as with Chrome's debugging
        // bar: nothing may be clicked or opened.
        const pages_before = context.pages().length;
        await activate_visual_recorder(cdp, 'Play');
        const refused = await recorder_status(cdp, 'Restore the recorded viewport size before playing.');
        await page.waitForTimeout(300);
        assert.deepEqual([refused, context.pages().length, page.url()], ['Restore the recorded viewport size before playing.', pages_before, origin + '/navigate.html']);

        // The size is right again.
        await host.evaluate(async function ([address, size]) {
            const url = new URL(address);
            await chrome.storage.local.set({ ['studio_recording:' + url.origin + url.pathname]: { ...size, steps: [{ type: 'companion' }] } });
        }, [page.url(), parent_size]);
        await page.reload();
        await page.locator('moss-studio-view').waitFor({ state: 'attached' });
        const playback = context.waitForEvent('page');
        await activate_visual_recorder(cdp, 'Play');
        const played = await playback.catch(async function () {
            const now = await page.evaluate(function () { return { width: innerWidth, height: innerHeight }; });
            throw new Error('No companion opened. Recorded ' + JSON.stringify(parent_size) + ', now ' + JSON.stringify(now) + ', pages ' + context.pages().length +
                ', status "' + await recorder_status(cdp, '') + '"');
        });
        await played.waitForEvent('close');
        await page.waitForFunction(function () {
            return !!document.querySelector('moss-studio-view');
        });
        assert.equal(await recorder_status(cdp, 'Playback complete.'), 'Playback complete.', 'pages ' + context.pages().length);
    } finally {
        await context.close();
    }
}

/*
 * serve() -> loopback server for the two checked-in HTML fixtures
 */
async function serve() {
    const fixtures = {
        '/article.html': '<!doctype html><article>Lecture</article><section class="comments">Comments</section>',
        '/navigate.html': '<!doctype html><button style="position:fixed;top:10px;left:10px;width:100px;height:35px" onclick="location.href=\'/arrive.html\'">Navigate</button>',
        '/arrive.html': '<!doctype html><button style="position:fixed;top:10px;left:10px;width:100px;height:35px" onclick="this.textContent=\'Arrived \' + ++this.dataset.count" data-count="0">Arrived 0</button>',
        '/blocked.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>',
        '/allowed.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>',
        '/recorder.html': '<!doctype html><button onclick="this.textContent=\'Click counted\'">Fixture click</button><label>Fixture private field<input type="password"></label>',
        '/moss-toast.html': await readFile(join(ROOT, 'examples/page-toast/moss-toast.html')),
        '/smoke.html': await readFile(join(ROOT, 'examples/selection-collector/smoke.html')),
    };
    const server = createServer(function (request, response) {
        if (!Object.hasOwn(fixtures, request.url)) {
            response.writeHead(404).end();
            return;
        }
        response.writeHead(200, { 'Content-Type': request.url.endsWith('.svg') ? 'image/svg+xml' : 'text/html; charset=utf-8' }).end(fixtures[request.url]);
    });
    await new Promise(function (resolve, reject) {
        server.once('error', reject).listen(0, '127.0.0.1', resolve);
    });
    return server;
}

const PARTS = [
    [smoke_launcher, 'Native Moss launcher, pin replacement, search, pause and article styling passed.'],
    [smoke_toast, 'B6: standalone toast and dashboard manifest parity passed.'],
    [smoke_collector, 'E6: the first shortcut after stopping the worker saved exactly once.'],
    [smoke_catalog_layout, 'Offline starter layouts at 200% zoom with RTL and forced colors passed.'],
    [smoke_studio, 'Studio preview isolation and standalone export passed.'],
    [smoke_companion, 'Companion handoff, origin isolation and close passed.'],
    [smoke_device, 'Mobile and tablet emulation, tab isolation and restoration passed.'],
    [smoke_device_manager, 'Moss restored normal view when the script was disabled.'],
    [smoke_recorder, 'Studio recorder saved a click and replayed it after reload.'],
    [smoke_recorder_navigation, 'Side-panel playback continued once after a configured full-page navigation.'],
    [smoke_studio_preferences, 'Studio preferences synchronized across open views and persisted.'],
    [smoke_modern_collector, 'Two-place collector, repeated selections, Undo and restart passed.'],
    [smoke_studio_catalog, 'Studio collector, optional access, request rule, new tab and offscreen parser passed.'],
    [smoke_studio_connections, 'Studio trusted site, malformed message rejection and missing native host passed.'],
    [smoke_visual_automation, 'The visual recorder applied a mobile viewport and played its companion recording.'],
    [smoke_studio_alarm, 'Studio scheduled action woke its worker and stored its result.'],
];
// MOSS_ONLY=launcher,toast runs only those parts, so separate parts can run side by side.
const only = process.env.MOSS_ONLY ? process.env.MOSS_ONLY.split(',') : [];
for (const name of only) {
    let known = false;
    for (const [part] of PARTS) {
        known = known || part.name === 'smoke_' + name;
    }
    assert.ok(known, 'Unknown part in MOSS_ONLY: ' + name);
}
const temp = await mkdtemp(join(tmpdir(), 'moss-browser-'));
const server = await serve();
try {
    const origin = 'http://127.0.0.1:' + server.address().port;
    for (const [part, message] of PARTS) {
        if (!only.length || only.includes(part.name.replace('smoke_', ''))) {
            await part(temp, origin);
            console.log(message);
        }
    }
} finally {
    server.close();
    await rm(temp, { recursive: true, force: true });
}
