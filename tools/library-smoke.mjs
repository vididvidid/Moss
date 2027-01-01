/*
 * Real-browser check of the App Library, the toolbar popup, icons, moss on website icons and
 * Discover. The catalog's answers are stand-ins, so the check needs no network.
 *
 * MOSS_SHOTS=folder keeps screenshots.
 */
'use strict';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { open_moss } from './demo-kit.mjs';

const RED = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8" fill="red"/></svg>';
const GIFT = '// ==UserScript==\n// @name Gift\n// @description Adds a line\n// @match http://127.0.0.1/*\n// @version 1.0\n// @grant none\n// ==/UserScript==\n' +
    'document.body.append(Object.assign(document.createElement("p"), { id: "gift", textContent: "gift" }));\n';

/*
 * code_for(name, site, folder) -> a tiny extension
 */
function code_for(name, site, folder) {
    return `// ==Moss==\n// name: ${name}\n// description: ${name} for tests\n// match: ${site}\n${folder ? '// folder: ' + folder + '\n' : ''}// ==/Moss==\nvoid 0;\n`;
}

/*
 * serve() -> a website: /icon has an icon, /plain has none, /strict forbids data pictures
 */
async function serve() {
    const server = createServer(function (request, response) {
        if (request.url === '/red.svg') {
            response.writeHead(200, { 'content-type': 'image/svg+xml' }).end(RED);
            return;
        }
        if (request.url === '/favicon.ico') {
            response.writeHead(404).end();
            return;
        }
        const headers = { 'content-type': 'text/html' };
        if (request.url === '/strict') {
            headers['content-security-policy'] = 'default-src \'self\'; img-src \'self\'';
        }
        const icon = request.url === '/plain' ? '' : '<link rel="icon" href="/red.svg">';
        response.writeHead(200, headers).end(`<!doctype html><title>Shop</title>${icon}<h1>Shop</h1>`);
    });
    await new Promise(function (resolve) { server.listen(0, '127.0.0.1', resolve); });
    return { server, origin: 'http://127.0.0.1:' + server.address().port };
}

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
 * tab_icon(worker, address, capped) -> the tab's icon once it does or doesn't carry moss
 */
async function tab_icon(worker, address, capped) {
    let icon = '';
    for (let turn = 0; turn < 60; turn++) {
        icon = await worker.evaluate(async function (url) {
            for (const tab of await chrome.tabs.query({})) {
                if (tab.url === url) {
                    return tab.favIconUrl || '';
                }
            }
            return '';
        }, address);
        if (icon.includes('moss-cap') === capped && (capped || icon !== '')) {
            return icon;
        }
        await new Promise(function (resolve) { setTimeout(resolve, 100); });
    }
    throw new Error(`${address} should ${capped ? '' : 'not '}have moss on its icon. It is: ${icon.slice(0, 120) || 'empty'}`);
}

/*
 * store_scripts(page, list) — add extensions [id, code, enabled] to Moss
 */
async function store_scripts(page, list) {
    await page.evaluate(async function (items) {
        const { scripts } = await chrome.storage.local.get('scripts');
        for (const [id, code, enabled] of items) {
            scripts[id] = { id, code, enabled, options: {}, source: null };
        }
        await chrome.storage.local.set({ scripts });
        await chrome.runtime.sendMessage({ type: 'sync.wait' });
    }, list);
}

/*
 * check_home(kit) -> folders, the cluster, the sheet, a new icon, another folder, the list
 */
async function check_home(kit) {
    const { page, home } = kit;
    await page.goto(home);
    await page.locator('#extensions .extension').first().waitFor();
    const list = [];
    for (let i = 1; i <= 6; i++) {
        list.push(['pack' + i, code_for('Pack ' + i, 'https://pack.example/*', 'Pack'), i === 6]);
    }
    list.push(['shop', code_for('Shop helper', 'http://127.0.0.1/*', '').replace('// ==/Moss==\nvoid 0;', '// grant: GM_registerMenuCommand\n// ==/Moss==\nGM_registerMenuCommand("Count the shops", function () {});'), true]);
    await store_scripts(page, list);
    const folder = page.locator('[data-folder=Pack]');
    await folder.waitFor();
    assert.equal(await folder.locator('.app').count(), 3, 'three large icons');
    assert.equal(await folder.locator('.app-cluster .app-icon').count(), 3, 'the rest in the small cluster');
    assert.equal(await folder.locator('.app').first().getAttribute('data-key'), 'pack6', 'the one that is on comes first');
    const large = await folder.locator('.app').first().boundingBox();
    const small = await folder.locator('.app-cluster .app-icon').first().boundingBox();
    assert.ok(small.width < large.width / 2 && Math.abs(small.width - small.height) < 2, 'small icons stay square');
    assert.deepEqual(await folder.locator('.app-name').allTextContents(), ['Pack 6', 'Pack 1', 'Pack 2', '3 more'], 'a name under every icon');
    for (const box of await page.locator('.folder-box').all()) {
        const size = await box.boundingBox();
        assert.ok(Math.abs(size.width - size.height) < 1, 'every folder is square, whatever the names');
    }
    await shot(page, 'library-home');
    await folder.locator('.app-cluster').click();
    assert.equal(await page.locator('#app-dialog .app').count(), 6);
    await shot(page, 'library-folder');
    await page.locator('#app-dialog [data-key=pack1]').click();
    const before = await page.locator('#app-dialog .app-icon').getAttribute('src');
    await page.getByRole('button', { name: 'New icon' }).click();
    await page.waitForFunction(function (old) { return document.querySelector('#app-dialog .app-icon').src !== old; }, before);
    await page.locator('#app-dialog .switch').click();
    await page.waitForFunction(async function () { return (await chrome.storage.local.get('scripts')).scripts.pack1.enabled; });
    const field = page.locator('#app-dialog input[list]');
    await field.fill('My things');
    await field.blur();
    await page.locator('[data-folder="My things"]').waitFor({ state: 'attached' });
    await shot(page, 'library-sheet');
    await page.locator('.dialog-close').click();
    await page.locator('#library-search').fill('pack 3');
    await page.locator('.app-grid [data-key=pack3]').waitFor();
    assert.equal(await page.locator('#extensions .app').count(), 1);
    await page.locator('#library-search').fill('');
    await page.locator('#layout-list').click();
    await page.locator('.list-row[data-key=pack3]').waitFor();
    await page.locator('#layout-library').click();
    await folder.waitFor();
}

/*
 * check_site_icons(kit) -> moss on the tab's icon with, without and despite a strict website
 */
async function check_site_icons(kit) {
    const { context, page, worker, origin } = kit;
    const site = await context.newPage();
    kit.site = site;
    for (const path of ['/icon', '/plain']) {
        await site.goto(origin + path);
        const icon = decodeURIComponent(await tab_icon(worker, origin + path, true));
        assert.equal(icon.includes('<image'), path !== '/plain', path + ' keeps its own icon under the moss');
    }
    // Chrome refuses embedded pictures there: the website simply keeps its own icon.
    await site.goto(origin + '/strict');
    await site.locator('link[data-moss-icon]').waitFor({ state: 'attached' });
    assert.equal(await tab_icon(worker, origin + '/strict', false), origin + '/red.svg');
    await site.goto(origin + '/icon');
    await tab_icon(worker, origin + '/icon', true);
    await page.evaluate(async function () { await chrome.storage.local.set({ settings: { 'popup.site_icon': false } }); });
    assert.equal(await tab_icon(worker, origin + '/icon', false), origin + '/red.svg');
    await page.evaluate(async function () { await chrome.storage.local.set({ settings: {} }); });
    await tab_icon(worker, origin + '/icon', true);
    // One made for this website covers the icon. One for all websites leaves only a little.
    const shop = code_for('Shop helper', 'http://127.0.0.1/*', '');
    const everywhere = code_for('Everywhere', '*://*/*', '');
    const kept = await page.evaluate(async function () { return (await chrome.storage.local.get('scripts')).scripts; });
    for (const [shop_on, all_on, amount] of [[true, true, 'full'], [false, true, 'some'], [true, false, 'full'], [false, false, '']]) {
        await store_scripts(page, [['shop', shop, shop_on], ['everywhere', everywhere, all_on]]);
        await site.locator(`link[data-moss-icon="${amount}"]`).waitFor({ state: amount === '' ? 'detached' : 'attached' });
        await tab_icon(worker, origin + '/icon', amount !== '');
    }
    await page.evaluate(async function (scripts) { await chrome.storage.local.set({ scripts }); }, kept);
    await tab_icon(worker, origin + '/icon', true);
}

/*
 * check_popup(kit) -> this website first, then the folders
 */
async function check_popup(kit) {
    const { context, worker, home, origin } = kit;
    const popup = await context.newPage();
    popup.setDefaultTimeout(8000);
    const tab = await worker.evaluate(async function (url) {
        const [found] = await chrome.tabs.query({ url: url + '/*' });
        return { id: found.id, url: found.url };
    }, origin);
    // Opened as a page, the popup would see itself as the current tab.
    await popup.addInitScript(function (current) { chrome.tabs.query = async function () { return [current]; }; }, tab);
    await popup.setViewportSize({ width: 360, height: 600 });
    await popup.goto(new URL('../popup/list.html', home).href);
    // First page: this website's extensions and nothing else. Last page: the App Library.
    const front = popup.locator('.home-page').first();
    await front.locator('[data-key=shop]').waitFor();
    assert.equal(await front.locator('[data-key=pack2]').count(), 0);
    assert.equal(await popup.locator('.dot').count(), 2);
    await popup.waitForTimeout(300);
    assert.equal(await popup.locator('#pages').evaluate(function (node) { return node.scrollLeft; }), 0, 'opens on the first page');
    assert.equal(await popup.getByText(/^(Commands|Discover|Library)$/).count(), 0);
    assert.ok(await popup.evaluate(function () { return document.body.scrollHeight <= 600 && document.body.scrollWidth <= 360; }), 'fits a Chrome popup');
    await shot(popup, 'library-popup');
    await popup.locator('.dot').last().click();
    await popup.locator('.dot[aria-current]:last-child').waitFor();
    await shot(popup, 'library-popup-last');
    await popup.locator('[data-folder=Pack] .folder-name').click();
    await popup.locator('#inside [data-key=pack2]').click();
    await popup.locator('#inside .app-sheet').getByText('Pack 2', { exact: true }).waitFor();
    await popup.locator('#back').click();
    await popup.locator('#inside .app-grid').waitFor();
    await popup.locator('#back').click();
    await popup.locator('.dot[aria-current]:last-child').waitFor();
    assert.ok(await popup.locator('#pages').evaluate(function (node) { return node.scrollLeft > 0; }), 'Back returns to the same page');
    await popup.keyboard.press('ArrowLeft');
    await popup.locator('.dot[aria-current]:first-child').waitFor();
    // A command of an extension is found by pressing the extension.
    await front.locator('[data-key=shop]').click();
    await popup.locator('.app-commands').getByText('Count the shops').waitFor();
    await shot(popup, 'library-popup-app');
    await popup.locator('#inside .switch').click();
    await tab_icon(worker, tab.url, false);
    await popup.locator('#inside .switch').click();
    await tab_icon(worker, tab.url, true);
    // Seventeen extensions for one website need a second page of icons.
    const many = [];
    for (let i = 0; i < 17; i++) {
        many.push(['many' + i, code_for('Many ' + i, 'http://127.0.0.1/*', 'Many'), false]);
    }
    await store_scripts(kit.page, many);
    await popup.reload();
    await popup.locator('.dot').nth(2).waitFor();
    assert.equal(await popup.locator('.home-page').first().locator('.app').count(), 16);
    await shot(popup, 'library-popup-many');
    await popup.close();
}

/*
 * check_discover(kit) -> search, see what it can do, add it, and find it running
 */
async function check_discover(kit) {
    const { context, page, home, origin, site } = kit;
    const code_url = 'https://update.greasyfork.org/scripts/1/Gift.user.js';
    const entry = { id: 1, name: 'Gift', description: 'Adds a line', users: [{ name: 'Ana' }], total_installs: 58666, license: 'MIT', code_updated_at: '2026-01-02', code_url };
    const asked = [];
    await context.route('https://api.greasyfork.org/**', async function (route) {
        asked.push(route.request().url());
        await route.fulfill({ json: [entry, { ...entry, id: 2, deleted: true }, { ...entry, id: 3, code_url: 'https://elsewhere.example/x.user.js' }] });
    });
    await context.route('https://update.greasyfork.org/**', async function (route) { await route.fulfill({ body: GIFT, contentType: 'text/javascript' }); });
    await page.goto(home + '#discover');
    await page.locator('#collections .offer').first().waitFor();
    assert.equal(asked.length, 0, 'nothing is asked before a search');
    await shot(page, 'library-discover');
    await page.locator('#market-search').fill('gift & more');
    await page.locator('#market-form button').click();
    const card = page.locator('#offers .offer');
    await card.first().waitFor();
    assert.equal(await card.count(), 1, 'deleted scripts and other addresses are left out');
    assert.match(await card.textContent(), /by Ana · 59K installs · MIT · updated 2026/);
    assert.match(asked[0], /q=gift%20%26%20more&page=1$/);
    await card.getByRole('button').click();
    await page.locator('#offer-dialog[open]').waitFor();
    assert.match(await page.locator('.offer-access').textContent(), /127\.0\.0\.1/);
    await shot(page, 'library-offer');
    await page.locator('#offer-add').click();
    await card.getByText('Added').waitFor();
    const added = await page.evaluate(async function (url) {
        for (const script of Object.values((await chrome.storage.local.get('scripts')).scripts)) {
            if (script.source && script.source.url === url) {
                await chrome.runtime.sendMessage({ type: 'sync.wait' });
                return script.enabled;
            }
        }
        return null;
    }, code_url);
    assert.equal(added, true);
    await site.goto(origin + '/icon');
    await site.locator('#gift').waitFor();
    await page.goto(home + '#discover/site/www.shop.example.com');
    await page.reload();
    await page.locator('#offers .offer').first().waitFor();
    assert.match(asked[asked.length - 1], /by-site\/shop\.example\.com\.json/);
}

/*
 * check_first_paint(kit) -> a light Moss on a dark computer is light before its code has run
 */
async function check_first_paint(kit) {
    const { context, home } = kit;
    const page = await context.newPage();
    await page.emulateMedia({ colorScheme: 'dark' });
    for (const [theme, colour] of [['light', /^rgb\(2\d\d, /], ['dark', /^rgb\([1-4]?\d, /]]) {
        await page.goto(home);
        await page.evaluate(async function (value) { await chrome.storage.local.set({ settings: { 'editor.theme': value } }); localStorage.setItem('moss_theme', value); }, theme);
        for (const path of ['index.html', '../studio/index.html', '../studio/script.html', '../popup/list.html']) {
            // Module code runs after parsing; the first script of the body-less head decides the first paint.
            await page.route(/\.js$/, async function (route) { await (route.request().url().endsWith('theme_first.js') ? route.continue() : route.abort()); });
            await page.goto(new URL(path, home).href);
            assert.match(await page.evaluate(function () { return getComputedStyle(document.body).backgroundColor; }), colour, theme + ' ' + path);
            await page.unroute(/\.js$/);
        }
    }
    await page.goto(home);
    await page.evaluate(async function () { await chrome.storage.local.set({ settings: {} }); localStorage.removeItem('moss_theme'); });
    await page.close();
}

/*
 * check_motion(kit) -> pages go on drawing after moving between them, and less motion is respected
 */
async function check_motion(kit) {
    const { context, home } = kit;
    const page = await context.newPage();
    const frames = function () {
        return page.evaluate(function () {
            return new Promise(function (resolve) {
                setTimeout(function () { resolve(false); }, 3000);
                requestAnimationFrame(function () { requestAnimationFrame(function () { resolve(true); }); });
            });
        });
    };
    await page.goto(new URL('../studio/index.html', home).href);
    await page.locator('#run-in-moss').click();
    await page.waitForURL(/live\.html/);
    assert.ok(await frames(), 'Use draws after Make');
    await page.locator('.brand').click();
    await page.waitForURL(/dashboard/);
    assert.ok(await frames(), 'Home draws after Use');
    await page.locator('#peek .moss-face').waitFor();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(await page.evaluate(function () {
        return document.getAnimations().length;
    }), 0, 'nothing moves for people who asked for less motion');
    const before = await page.evaluate(function () { return document.documentElement.dataset.theme; });
    await page.locator('#theme-toggle').click();
    await page.waitForFunction(function (old) { return document.documentElement.dataset.theme !== old; }, before);
    await page.evaluate(async function () { await chrome.storage.local.set({ settings: {} }); localStorage.removeItem('moss_theme'); });
    await page.close();
}

/*
 * check_new_dialog(kit) -> one question at a time, and the simple editor
 */
async function check_new_dialog(kit) {
    const { page, home } = kit;
    await page.goto(new URL('../studio/index.html?new=', home).href);
    await page.locator('#new-extension[open]').waitFor();
    assert.equal(await page.locator('.new-kind:visible').count(), 4);
    assert.equal(await page.locator('.new-card:visible').count(), 0);
    await page.locator('[data-go=tool]').click();
    assert.equal(await page.locator('.new-card:visible').count(), 4);
    await page.locator('#new-back').click();
    await page.locator('[data-go=tool]').click();
    await page.locator('[data-starter=popup]').click();
    await page.locator('#icon-field img').waitFor();
    for (const id of ['more', 'layout', 'placement', 'place-strip', 'block-palette']) {
        assert.equal(await page.locator('#' + id).isVisible(), false, id + ' is folded away in the simple view');
    }
    await page.locator('#block-add > summary').click();
    await page.locator('.block-chip:visible').nth(7).waitFor(); // it unfolds
    assert.equal(await page.locator('.block-chip:visible').count(), 8, 'the common steps come first');
    await shot(page, 'studio-simple');
    await page.locator('#block-all').click();
    assert.ok(await page.locator('.block-chip:visible').count() > 20);
    await page.locator('.detail-switch [data-detail=all]').click();
    assert.equal(await page.locator('#block-all').isVisible(), false);
    for (const id of ['more', 'layout', 'placement', 'place-strip', 'block-palette']) {
        assert.equal(await page.locator('#' + id).isVisible(), true, id);
    }
    await page.reload();
    await page.locator('#more').waitFor();
    await page.locator('.detail-switch [data-detail=simple]').click();
    await page.locator('#more').waitFor({ state: 'hidden' });
}

const temp = await mkdtemp(join(tmpdir(), 'moss-library-'));
const { server, origin } = await serve();
const kit = { ...await open_moss(temp, true), origin };
kit.page.setDefaultTimeout(8000);
let failed = 0;
try {
    for (const [name, check] of [['App Library in Home', check_home], ['Moss on website icons', check_site_icons], ['Toolbar popup', check_popup],
        ['Discover', check_discover], ['No flash of the other theme', check_first_paint], ['Motion', check_motion], ['New extension, one question at a time', check_new_dialog]]) {
        try {
            await check(kit);
            console.log('ok   ' + name);
        } catch (error) {
            failed++;
            console.log('FAIL ' + name + '\n' + error.stack.split('\n').slice(0, 9).join('\n'));
        }
    }
    assert.deepEqual(kit.problems, []);
} finally {
    await kit.context.close();
    server.close();
    await rm(temp, { recursive: true, force: true, maxRetries: 5 });
}
process.exitCode = failed ? 1 : 0;
