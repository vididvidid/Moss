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
import { template_source } from '../src/lib/studio-templates.js';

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
 * smoke_studio(temp) -> exercise the Studio editor and run the downloaded popup
 */
async function smoke_studio(temp, origin) {
    const output = join(temp, 'studio-export');
    const context = await launch(join(temp, 'studio-profile'), ROOT);
    try {
        const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
        const dashboard = await context.newPage();
        await dashboard.goto(new URL('dashboard/index.html', worker.url()).href);
        await dashboard.getByRole('link', { name: '+ Extension' }).click();
        await dashboard.getByRole('button', { name: 'Count words' }).click();
        await dashboard.getByText('2 words', { exact: true }).waitFor({ timeout: 5000 });
        await dashboard.getByRole('button', { name: 'New project' }).click();
        await dashboard.getByLabel('Name', { exact: true }).fill('Second draft');
        await dashboard.getByLabel('Name', { exact: true }).blur();
        await dashboard.reload();
        assert.equal(await dashboard.getByLabel('Name', { exact: true }).inputValue(), 'Second draft');
        await dashboard.getByLabel('Project', { exact: true }).selectOption('original');
        assert.equal(await dashboard.getByLabel('Name', { exact: true }).inputValue(), 'Word counter');
        await dashboard.locator('#layout summary').click();
        await dashboard.getByRole('button', { name: 'Add text' }).click();
        await dashboard.getByRole('button', { name: 'Save current layout' }).click();
        await dashboard.locator('#starter').selectOption('panel');
        await dashboard.getByRole('button', { name: 'Apply layout' }).click();
        assert.equal(await dashboard.locator('#preview h1').innerText(), 'Text cleaner');
        await dashboard.locator('#preview').getByText('Add a short instruction.', { exact: true }).waitFor();
        await dashboard.getByRole('button', { name: 'Undo', exact: true }).click();
        assert.equal(await dashboard.locator('#preview').getByText('Add a short instruction.', { exact: true }).count(), 0);
        await dashboard.locator('#starter').selectOption('popup');
        await dashboard.getByLabel('Add a component or group').selectOption('instructions');
        await dashboard.getByRole('button', { name: 'Add part' }).click();
        await dashboard.locator('#preview').getByRole('button', { name: 'Help', exact: true }).click();
        await dashboard.getByRole('dialog').waitFor();
        await dashboard.keyboard.press('Escape');
        assert.equal(await dashboard.getByRole('dialog').count(), 0);
        await dashboard.locator('#logic summary').click();
        await dashboard.getByRole('button', { name: 'Add action' }).click();
        await dashboard.getByLabel('Toolbar popup action').selectOption({ label: 'New action' });
        await dashboard.locator('#preview').getByRole('button', { name: 'New action' }).click();
        await dashboard.locator('#preview output').getByText('hello moss', { exact: true }).waitFor();
        await dashboard.locator('#starter').selectOption('popup');
        await dashboard.locator('#logic summary').click();

        await dashboard.locator('#logic summary').click();
        for (const [code, result] of [
            ['const value = 1;\nconst broken = ;', /^Action line 2:/],
            ['while (true) {}', 'Action timed out.'],
            ['try { await fetch("https://example.test"); return "escaped"; } catch { return "network blocked"; }', 'network blocked'],
            ['return "<b>sample</b>";', '<b>sample</b>'],
        ]) {
            await dashboard.locator('#code').fill(code);
            await dashboard.getByRole('button', { name: 'Count words' }).click();
            await dashboard.getByText(result, { exact: true }).waitFor({ timeout: 5000 });
        }
        assert.equal(await dashboard.locator('#preview output b').count(), 0);
        await dashboard.reload();
        assert.equal(await dashboard.locator('#code').inputValue(), 'return "<b>sample</b>";');
        const saved_source = dashboard.waitForEvent('download');
        await dashboard.getByRole('button', { name: 'Download source' }).click();
        const saved_path = join(temp, 'saved-studio.json');
        await (await saved_source).saveAs(saved_path);
        await dashboard.locator('#file').setInputFiles(saved_path);
        await dashboard.getByRole('button', { name: 'Count words' }).click();
        await dashboard.getByText('<b>sample</b>', { exact: true }).waitFor();
        const pending = dashboard.waitForEvent('download');
        await dashboard.locator('#export').click();
        const archive = join(temp, 'studio.zip');
        await (await pending).saveAs(archive);
        execFileSync('unzip', ['-q', archive, '-d', output]);
        const project_download = dashboard.waitForEvent('download');
        await dashboard.getByRole('button', { name: 'Download developer project' }).click();
        const project_archive = join(temp, 'studio-project.zip');
        const project = join(temp, 'studio-project');
        await (await project_download).saveAs(project_archive);
        execFileSync('unzip', ['-q', project_archive, '-d', project]);
        const project_build = join(temp, 'studio-project-build');
        build(join(project, 'moss.json'), project_build);
        for (const file of ['manifest.json', 'popup.html', 'view.js', 'view.css']) {
            assert.deepEqual(await readFile(join(output, file)), await readFile(join(project_build, file)));
        }

        await dashboard.locator('#places input[value="page"]').check();
        await dashboard.locator('#scope').fill('http://127.0.0.1/*');
        await dashboard.locator('#scope').blur();
        const script_file = dashboard.waitForEvent('download');
        await dashboard.locator('#export-moss').click();
        const script_path = join(temp, 'studio-page.moss');
        await (await script_file).saveAs(script_path);
        const settings = await context.newPage();
        await settings.goto('chrome://extensions/?id=' + new URL(worker.url()).hostname);
        await settings.locator('#allow-user-scripts cr-toggle').click();
        await dashboard.goto(new URL('dashboard/index.html', worker.url()).href);
        await dashboard.locator('#import-file').setInputFiles(script_path);
        await dashboard.waitForFunction(function () {
            return document.querySelector('#code').value.includes('moss-studio-view');
        });
        await dashboard.locator('#enabled').check();
        await dashboard.evaluate(function () { return chrome.runtime.sendMessage({ type: 'sync.wait' }); });
        const fixture = await context.newPage();
        await fixture.goto(origin + '/smoke.html');
        await fixture.locator('moss-studio-view').waitFor({ state: 'attached', timeout: 5000 });
        const cdp = await context.newCDPSession(fixture);
        assert.equal(await recorder_control(cdp, 'Hide panel'), true);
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
    const output = join(temp, 'device-manager');
    execFileSync(process.execPath, ['tools/moss.js', 'manager-with-device', '--out', output], { cwd: ROOT });
    const context = await launch(join(temp, 'device-manager-profile'), output);
    try {
        const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
        const id = new URL(worker.url()).hostname;
        const settings = await context.newPage();
        await settings.goto('chrome://extensions/?id=' + id);
        await settings.locator('#allow-user-scripts cr-toggle').click();
        const dashboard = await context.newPage();
        await dashboard.goto(new URL('dashboard/index.html', worker.url()).href);
        await dashboard.locator('#import-file').setInputFiles(join(ROOT, 'tests/fixtures/userscripts/device.user.js'));
        await dashboard.locator('#code').waitFor();
        await dashboard.waitForFunction(function () {
            return document.querySelector('#code').value.includes('Moss device smoke fixture');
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
         * press(name) -> wait for the named recorder control and activate it
         */
        async function press(name) {
            for (let attempt = 0; attempt < 30; attempt++) {
                if (await recorder_control(cdp, name)) {
                    return;
                }
                await new Promise(function (resolve) { setTimeout(resolve, 40); });
            }
            throw new Error('Could not activate recorder control ' + name);
        }
        await press('Record');
        await page.getByRole('button', { name: 'Fixture click' }).click();
        await press('Stop');
        for (let attempt = 0; attempt < 30; attempt++) {
            const state = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
            if (count_text(state.root, 'Recording saved.')) {
                break;
            }
            await new Promise(function (resolve) { setTimeout(resolve, 40); });
        }
        await page.reload();
        await page.locator('moss-studio-view').waitFor({ state: 'attached' });
        await press('Add pause');
        await press('Wait for page');
        await press('Undo step edit');
        await press('Play');
        await page.getByText('Click counted', { exact: true }).waitFor({ timeout: 5000 });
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
        ...STARTER, places: ['popup', 'options', 'panel'], field_type: 'choice',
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
        await options.getByLabel('Text').selectOption('saved text choice');
        await options.getByRole('button', { name: 'Count words' }).click();
        await options.getByText('3 words', { exact: true }).waitFor({ timeout: 5000 });
        await popup.waitForFunction(function () {
            return document.querySelector('select').value === 'saved text choice';
        });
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
 * smoke_studio_catalog(temp, origin) -> exercise collector shortcuts and an offscreen parser
 */
async function smoke_studio_catalog(temp, origin) {
    const input = join(temp, 'catalog.json');
    const output = join(temp, 'catalog-export');
    const spec = template_source('collector', STARTER);
    spec.capabilities.push('html', 'download', 'image_rule');
    spec.image_url = origin + '/blocked.svg';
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
        await fixture.getByText('Selection saved', { exact: true }).waitFor({ timeout: 5000 });
        await view.getByRole('button', { name: 'Show saved selections' }).click();
        await view.getByText('A modular extension', { exact: true }).waitFor({ timeout: 5000 });
        assert.equal(await view.evaluate(function () {
            return chrome.permissions.contains({ permissions: ['downloads'] });
        }), false);
        const newtab = await context.newPage();
        await newtab.goto('chrome://newtab');
        await newtab.getByRole('button', { name: 'Read title' }).click();
        await newtab.getByText('Local sample title', { exact: true }).waitFor({ timeout: 5000 });
        await view.goto(base + '/options.html');
        await view.getByRole('button', { name: 'Clear saved selections' }).click();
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
        await recorder_eval(cdp, 'function () { this.querySelector("select").value = "mobile"; }');
        assert.equal(await recorder_control(cdp, 'Apply device'), true);
        await page.waitForFunction(function () { return screen.width === 390 && navigator.maxTouchPoints === 5; });
        await page.locator('moss-studio-view').waitFor({ state: 'attached' });
        await recorder_eval(cdp, 'function () { this.querySelector("select").value = "desktop"; }');
        assert.equal(await recorder_control(cdp, 'Apply device'), true);
        await page.waitForFunction(function () { return navigator.maxTouchPoints !== 5; });
        await page.locator('moss-studio-view').waitFor({ state: 'attached' });
        const pending = context.waitForEvent('page');
        assert.equal(await recorder_control(cdp, 'Open companion to record'), true);
        const child = await pending;
        await child.waitForURL(destination.href);
        await child.locator('moss-studio-view').waitFor({ state: 'attached' });
        const child_size = await child.evaluate(function () { return { width: innerWidth, height: innerHeight }; });
        const parent_size = await page.evaluate(function () { return { width: innerWidth, height: innerHeight }; });
        await host.evaluate(async function (setup) {
            const storage = {};
            for (const [address, size, steps] of setup) {
                const url = new URL(address);
                storage['studio_recording:' + url.origin + url.pathname] = { ...size, steps };
            }
            await chrome.storage.local.set(storage);
        }, [[destination.href, child_size, [{ x: 50, y: 25, delay: 0 }]],
            [page.url(), parent_size, [{ type: 'companion' }]]]);
        assert.equal(await recorder_control(cdp, 'Close companion'), true);
        await child.waitForEvent('close');
        await page.reload();
        await page.locator('moss-studio-view').waitFor({ state: 'attached' });
        const playback = context.waitForEvent('page');
        assert.equal(await recorder_control(cdp, 'Play'), true);
        const played = await playback;
        await played.waitForEvent('close');
        await page.waitForFunction(function () {
            return !!document.querySelector('moss-studio-view');
        });
        let result;
        for (let i = 0; i < 40; i++) {
            result = await recorder_eval(cdp, 'function () { return this.querySelector("output").textContent; }');
            if (result === 'Playback complete.') {
                break;
            }
            await new Promise(function (resolve) { setTimeout(resolve, 100); });
        }
        assert.equal(result, 'Playback complete.');
    } finally {
        await context.close();
    }
}

/*
 * serve() -> loopback server for the two checked-in HTML fixtures
 */
async function serve() {
    const fixtures = {
        '/navigate.html': '<!doctype html><button style="position:fixed;top:10px;left:10px;width:100px;height:35px" onclick="location.href=\'/arrive.html\'">Navigate</button>',
        '/arrive.html': '<!doctype html><button style="position:fixed;top:10px;left:10px;width:100px;height:35px" onclick="this.textContent=\'Arrived \' + ++this.dataset.count" data-count="0">Arrived 0</button>',
        '/blocked.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>',
        '/allowed.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>',
        '/recorder.html': '<!doctype html><button onclick="this.textContent=\'Click counted\'">Fixture click</button>',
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

const temp = await mkdtemp(join(tmpdir(), 'moss-browser-'));
const server = await serve();
try {
    const origin = 'http://127.0.0.1:' + server.address().port;
    await smoke_toast(temp, origin);
    console.log('B6: standalone toast and dashboard manifest parity passed.');
    await smoke_collector(temp, origin);
    console.log('E6: the first shortcut after stopping the worker saved exactly once.');
    await smoke_studio(temp, origin);
    console.log('Studio preview isolation and standalone export passed.');
    await smoke_companion(temp, origin);
    console.log('Companion handoff, origin isolation and close passed.');
    await smoke_device(temp, origin);
    console.log('Mobile and tablet emulation, tab isolation and restoration passed.');
    await smoke_device_manager(temp, origin);
    console.log('Device-enabled manager restored normal view when the script was disabled.');
    await smoke_recorder(temp, origin);
    console.log('Studio recorder saved a click and replayed it after reload.');
    await smoke_recorder_navigation(temp, origin);
    console.log('Side-panel playback continued once after a configured full-page navigation.');
    await smoke_studio_preferences(temp);
    console.log('Studio preferences synchronized across open views and persisted.');
    await smoke_studio_catalog(temp, origin);
    console.log('Studio collector, optional access, request rule, new tab and offscreen parser passed.');
    await smoke_studio_connections(temp);
    console.log('Studio trusted site, malformed message rejection and missing native host passed.');
    await smoke_visual_automation(temp, origin);
    console.log('The visual recorder applied a mobile viewport and played its companion recording.');
    await smoke_studio_alarm(temp);
    console.log('Studio scheduled action woke its worker and stored its result.');
} finally {
    server.close();
    await rm(temp, { recursive: true, force: true });
}
