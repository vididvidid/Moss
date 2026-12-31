'use strict';
/*
 * Real-browser walk through Moss as a new customer: one New button, three steps, one
 * editor, and Settings and Guide as grouped categories.
 *
 * MOSS_PLAYWRIGHT  path to a playwright package     MOSS_CHROMIUM  browser executable
 * MOSS_SHOTS       optional folder for screenshots
 */
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.MOSS_PLAYWRIGHT || 'playwright');

/*
 * shot(page, name) -> keep a screenshot when MOSS_SHOTS is set
 */
async function shot(page, name) {
    if (process.env.MOSS_SHOTS) {
        await page.waitForTimeout(250);
        await page.screenshot({ path: join(process.env.MOSS_SHOTS, name + '.png') });
    }
}

/*
 * fits(page) — nothing may be wider than the window
 */
async function fits(page) {
    assert.equal(await page.evaluate(function () { return document.documentElement.scrollWidth <= innerWidth; }), true, page.url());
}

/*
 * smoke_three_steps(page, home) -> make from an example, use it, export it, find it in Home
 */
async function smoke_three_steps(page, home) {
    await page.goto(home);
    await page.locator('#extensions .extension').first().waitFor();
    await shot(page, 'home');
    assert.equal(await page.getByText(/new script/i).count(), 0);
    await page.getByRole('link', { name: 'New extension' }).click();
    await page.locator('#new-extension[open]').waitFor();
    await shot(page, 'new');
    await page.locator('[data-go=tool]').click();
    await page.locator('[data-starter=panel]').click();
    await page.locator('#name').fill('Neat text');
    await page.locator('#name').blur();
    await page.locator('#run-in-moss').click();
    await page.waitForURL(/live\.html/);
    await page.locator('#app-name').getByText('Neat text').waitFor();
    await shot(page, 'use');
    const saved = page.waitForEvent('download');
    await page.locator('#download-zip').click();
    assert.match((await saved).suggestedFilename(), /\.zip$/);
    await page.getByRole('link', { name: 'Make' }).click();
    await page.waitForURL(/studio\/index\.html/);
    assert.equal(await page.locator('#name').inputValue(), 'Neat text');
    await page.goto(home);
    await page.locator('#layout-list').click();
    const row = page.locator('.extension', { hasText: 'Neat text' });
    await row.waitFor();
    assert.equal(await row.count(), 1);
    assert.equal(await row.getByRole('checkbox').isChecked(), true);
    await row.getByRole('checkbox').click();
    await page.waitForFunction(async function () {
        const apps = Object.values((await chrome.storage.local.get('studio_apps')).studio_apps);
        return apps.length === 1 && apps[0].enabled === false;
    });
    await row.getByRole('button', { name: /^Delete/ }).click();
    await row.waitFor({ state: 'detached' });
}

/*
 * smoke_import(page, home, temp) -> a userscript opens in Studio and is edited without code
 */
async function smoke_import(page, home, temp) {
    const file = join(temp, 'sample.user.js');
    await writeFile(file, '// ==UserScript==\n// @name Sample tool\n// @version 1\n// @match https://old.example/*\n// ==/UserScript==\nconsole.log(1);\n');
    await page.goto(home);
    await page.locator('#extensions .extension').first().waitFor();
    await page.locator('#import-file').setInputFiles(file);
    await page.waitForURL(/studio\/script\.html\?id=/);
    await page.locator('#basic-name').waitFor();
    assert.equal(await page.locator('#basic-name').inputValue(), 'Sample tool');
    await page.locator('#basic-name').fill('Better tool');
    await page.locator('#basic-sites').fill('new.example\nhttps://docs.example/guide');
    await page.locator('#basic-sites').blur();
    await page.locator('#dirty').waitFor();
    await shot(page, 'basics');
    await page.locator('#use').click();
    await page.getByText(/^It is on\./).waitFor();
    const stored = await page.evaluate(async function () {
        const id = new URLSearchParams(location.search).get('id');
        return (await chrome.storage.local.get('scripts')).scripts[id];
    });
    assert.equal(stored.enabled, true);
    assert.match(stored.code, /@name\s+Better tool/);
    assert.match(stored.code, /@match\s+\*:\/\/\*\.new\.example\/\*/);
    assert.match(stored.code, /console\.log\(1\);\n$/);
    await page.locator('#basic-sites').fill('not a site');
    await page.locator('#basic-sites').blur();
    await page.getByText(/is not a website/).waitFor();
    assert.equal(await page.locator('[data-tab=code]').isVisible(), false);
    await page.locator('.detail-switch [data-detail=all]').click();
    for (const tab of ['code', 'options', 'bundle', 'values']) {
        await page.locator(`[data-tab=${tab}]`).click();
        await page.locator(`[data-pane=${tab}]`).waitFor();
    }
    await page.locator('[data-tab=code]').click();
    await shot(page, 'code');
    await page.locator('#export').click();
    const saved = page.waitForEvent('download');
    await page.locator('#ex-files li').first().waitFor();
    await page.locator('#ex-download').click();
    assert.equal((await saved).suggestedFilename(), 'better-tool-extension.zip');
    await page.goto(home + '?id=' + stored.id);
    await page.waitForURL(/studio\/script\.html\?id=/);
    await page.goto(home);
    await page.locator('#layout-list').click();
    const row = page.locator('.extension', { hasText: 'Better tool' });
    await row.getByRole('link').click();
    await page.waitForURL(/studio\/script\.html/);
    await page.locator('#editor-menu summary').click();
    await page.locator('#delete').click();
    await page.waitForURL(/dashboard/);
    await page.locator('#extensions .extension').first().waitFor();
    assert.equal(await row.count(), 0);
    await page.goto(home + '#settings/trash');
    await page.getByRole('button', { name: 'Restore' }).click();
    await page.goto(home + '#');
    await row.waitFor();
}

/*
 * smoke_for_site(page, home) -> the popup's New button starts with the website filled in
 */
async function smoke_for_site(page, home) {
    await page.goto(home + '?new=' + encodeURIComponent('https://news.example.com'));
    await page.locator('#new-extension[open]').waitFor();
    assert.equal(await page.locator('#new-address').inputValue(), 'news.example.com');
    await page.locator('[data-go=tool]').click();
    await page.locator('#new-more summary').click();
    await page.locator('[data-starter=page_helper]').click();
    assert.equal(await page.locator('#scope').inputValue(), 'https://news.example.com/*');
    await page.goto(home + '?new=' + encodeURIComponent('https://news.example.com'));
    await page.getByRole('link', { name: 'Write code' }).click();
    await page.waitForURL(/script\.html\?id=/);
    assert.match(await page.locator('#code').inputValue(), /https:\/\/news\.example\.com\/\*/);
    const picker = page.locator('#project');
    await picker.locator('option:checked', { hasText: 'New extension' }).waitFor({ state: 'attached' });
    assert.equal(await page.locator('#item-name').inputValue(), 'New extension');
    await picker.selectOption({ label: 'Page floating helper' });
    await page.waitForURL(/studio\/index\.html\?project=/);
    await page.goto(home);
    await page.locator('#shared-code summary').click();
    await page.locator('#shared-list a').first().click();
    await page.waitForURL(/script\.html\?module=/);
    await page.locator('#code').waitFor();
}

/*
 * smoke_settings(page, home) -> categories, search, saving, and Back on a phone-sized screen
 */
async function smoke_settings(page, home) {
    await page.goto(home + '#settings');
    await page.locator('#view-settings .split-list .list-row').first().waitFor();
    await shot(page, 'settings');
    await page.locator('#view-settings').getByRole('link', { name: 'Code editor' }).click();
    await page.locator('[id="setting-editor.wrap"]').click();
    await page.waitForFunction(async function () {
        return ((await chrome.storage.local.get('settings')).settings || {})['editor.wrap'] === true;
    });
    await page.locator('#find-settings').fill('token');
    await page.locator('#view-settings .split-groups').getByRole('link').first().click();
    await page.waitForFunction(function () { return document.activeElement.id === 'setting-github.token'; });
    await page.goto(home + '#guide');
    await page.locator('#view-guide').getByRole('heading', { name: 'Three steps' }).waitFor();
    await shot(page, 'guide');
    for (const row of await page.locator('#view-guide .split-list .list-row').all()) {
        await row.click();
        assert.ok((await page.locator('#view-guide .topic').innerText()).length > 60);
    }
    await page.locator('#keys-doc table').waitFor();
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto(home + '#settings');
    await page.locator('#view-settings .split-detail').waitFor({ state: 'hidden' });
    await fits(page);
    await shot(page, 'settings-phone');
    await page.locator('#view-settings').getByRole('link', { name: 'Updates' }).click();
    await page.locator('#view-settings .split-list').waitFor({ state: 'hidden' });
    await fits(page);
    await shot(page, 'settings-phone-page');
    await page.locator('#view-settings .split-back').click();
    await page.locator('#view-settings .split-list').waitFor();
    for (const path of ['#', '#discover', '#guide/header', '#settings/backup', '../studio/index.html', '../studio/index.html?new=']) {
        await page.goto(new URL(path, home).href);
        await page.locator('main:visible').first().waitFor();
        await fits(page);
    }
    await page.goto(home);
    await page.locator('#extensions .extension').first().waitFor();
    await shot(page, 'home-phone');
    await page.locator('#extensions .app').first().click();
    await shot(page, 'sheet-phone');
    await page.getByRole('button', { name: 'Edit in Studio' }).click();
    await page.locator('header .steps').waitFor();
    await fits(page);
    await shot(page, 'studio-phone');
    await page.setViewportSize({ width: 1280, height: 900 });
}

const FLOWS = [
    ['Make, use, export and delete from one list', smoke_three_steps],
    ['A userscript opens in Studio and is edited, used, exported, deleted and restored', smoke_import],
    ['New for a website, written code, the project menu and shared code', smoke_for_site],
    ['Settings and Guide categories, search and phone layout', smoke_settings],
];
const temp = await mkdtemp(join(tmpdir(), 'moss-home-'));

/*
 * run_flow(name, flow, number) — one flow in its own browser profile
 */
async function run_flow(name, flow, number) {
    const context = await chromium.launchPersistentContext(join(temp, 'profile-' + number), {
        executablePath: process.env.MOSS_CHROMIUM, channel: process.env.MOSS_CHROMIUM ? undefined : 'chromium', headless: false,
        viewport: { width: 1280, height: 900 }, args: ['--load-extension=' + ROOT, '--disable-extensions-except=' + ROOT],
    });
    try {
        const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
        const page = await context.newPage();
        page.setDefaultTimeout(8000);
        const problems = [];
        page.on('pageerror', function (error) { problems.push(error.message); });
        page.on('dialog', function (dialog) { void dialog.accept(); });
        await flow(page, 'chrome-extension://' + new URL(worker.url()).hostname + '/src/dashboard/index.html', temp);
        assert.deepEqual(problems, []);
        console.log(name + ' passed.');
    } finally {
        await context.close();
    }
}

try {
    const running = [];
    for (let i = 0; i < FLOWS.length; i++) {
        running.push(run_flow(FLOWS[i][0], FLOWS[i][1], i));
    }
    let failed = null;
    for (const result of await Promise.allSettled(running)) {
        if (result.status === 'rejected') {
            console.error(result.reason);
            failed = result.reason;
        }
    }
    process.exitCode = failed === null ? 0 : 1;
} finally {
    await rm(temp, { recursive: true, force: true });
}
