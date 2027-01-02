'use strict';
/*
 * The reading preset from start to end, on made-up secure websites that are answered here.
 * moss:     made in the side panel, adjusted, compared and left alone on other layouts
 * personal: the same size as a recipe in Moss Personal: previewed, refused, allowed, adjusted,
 *           paused, kept after a restart and forgotten. Chrome's own question is answered with keys.
 *
 * See demo-kit.mjs for the environment. MOSS_ONLY=moss,personal runs only those parts. MOSS_SHOTS:
 * optional folder for pictures. Needs python3 and libXtst for the keys.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ARTICLE, OTHERS, page_with } from '../tests/fixtures/articles.mjs';
import { open_moss, ROOT } from './demo-kit.mjs';
import { open_panel } from './panel-kit.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.MOSS_PLAYWRIGHT || 'playwright');
const SITE = 'https://www.reader.test';
const SAY = 'document.querySelector("#blocks-say").textContent';
const STORIES = '<section aria-label="Trending stories"><h2>Trending stories</h2><a href="#x">More</a></section>';
const temp = await mkdtemp(join(tmpdir(), 'moss-reading-'));

/*
 * answer(context) — every secure website shows an article, except on the other fixtures' paths
 */
async function answer(context) {
    await context.route(/^https:/, async function (route) {
        const name = new URL(route.request().url()).pathname.slice(1);
        await route.fulfill({ contentType: 'text/html', body: page_with(OTHERS[name] || (name === 'both' ? ARTICLE + STORIES : ARTICLE)) });
    });
}

/*
 * size_on(site) -> the size of the first paragraph
 */
function size_on(site) {
    return site.evaluate(function () { return getComputedStyle(document.querySelector('main p')).fontSize; });
}

/*
 * until_size(site, size) — wait until the first paragraph has that size
 */
async function until_size(site, size) {
    await site.waitForFunction(function (wanted) {
        const text = document.querySelector('main p');
        return text !== null && getComputedStyle(text).fontSize === wanted;
    }, size, { polling: 50 });
}

/*
 * check_moss() -> from a blank start beside the website to an adjusted preset
 */
async function check_moss() {
    const { context, page, home, problems } = await open_moss(join(temp, 'moss'), true);
    try {
        context.setDefaultTimeout(10000);
        await answer(context);
        await page.goto(home);
        await page.locator('#extensions').waitFor();
        const site = await context.newPage();
        await site.goto(SITE + '/lesson');
        const popup = await context.newPage();
        await popup.addInitScript(function () {
            const query = chrome.tabs.query.bind(chrome.tabs);
            chrome.tabs.query = function (wanted) { return query(wanted.active ? { url: 'https://www.reader.test/*' } : wanted); };
        });
        await popup.goto(new URL('../popup/list.html', home).href);
        await popup.locator('#new-here').click();
        await site.bringToFront();
        const panel = await open_panel(page, /index\.html\?new=.*&tab=\d+/);
        await panel.until('document.querySelector("#new-reading") !== null', 'The preset is offered');
        assert.ok(await panel.run('document.querySelector("#new-blocks") !== null'), 'a blank start is still there');
        await panel.run('document.querySelector("#new-reading").click()');
        assert.match(await panel.run('document.querySelector("#new-reading-where").textContent'), /https:\/\/www\.reader\.test .*nowhere else/);
        await panel.shot('reading-new');
        await panel.run('setTimeout(function () { document.querySelector("#new-reading-form button").click(); }, 0)');
        await panel.until('document.querySelector("#blocks-work") !== null && document.querySelector("#blocks-work").offsetParent !== null', 'It opens as blocks');
        await until_size(site, '22px');
        const code = await panel.run('document.querySelector("#code").value');
        assert.match(code, /^\/\/ match:\s+https:\/\/www\.reader\.test\/\*$/m, 'one website, exactly');

        // One value to change, seen at once, and the keyboard stays on it.
        await panel.run('const size = document.querySelector("[data-key$=size]"); size.focus(); size.value = "26"; size.dispatchEvent(new Event("change"))');
        await until_size(site, '26px');
        await panel.until('/article text is changed/.test(' + SAY + ')', 'It says so');
        assert.equal(await panel.run('document.activeElement.dataset.key'), '0 0 size');
        await panel.shot('reading-blocks');
        await panel.run('document.querySelector("[data-key$=off]").click()');
        await until_size(site, '16px');
        await panel.run('document.querySelector("[data-key$=off]").click()');
        await until_size(site, '26px');
        for (const name of Object.keys(OTHERS)) {
            await site.goto(SITE + '/' + name);
            await panel.until('/no plain article/.test(' + SAY + ')', name + ' is not called a success');
            assert.equal(await size_on(site), '16px', name);
        }
        await site.goto('https://reader.test/lesson');
        await site.waitForTimeout(600);
        assert.equal(await size_on(site), '16px', 'not under another name');
        const recipe = await panel.run('Promise.all([import("/src/lib/page_blocks.js")]).then(function (found) { return found[0].reading_of(document.querySelector("#code").value); })');
        assert.deepEqual(recipe, { version: 1, host: 'www.reader.test', size: 26 });
        assert.deepEqual(problems, []);
    } finally {
        await context.close();
    }
    console.log('ok   Larger article text is made, adjusted and compared in the side panel');
}

/*
 * keys(...names) — press keys in Chrome's own question, which no page can see
 */
function keys(...names) {
    for (const name of names) {
        execFileSync('python3', [join(ROOT, 'tools/browser-keys.py'), name]);
    }
}

/*
 * open_personal() -> { context, worker, site, popup } with Moss Personal; popup is its popup in a
 * window of its own, told which tab is the website
 */
async function open_personal() {
    const folder = join(ROOT, 'personal');
    const context = await chromium.launchPersistentContext(join(temp, 'personal'), {
        executablePath: process.env.MOSS_CHROMIUM, channel: process.env.MOSS_CHROMIUM ? undefined : 'chromium', headless: false,
        args: ['--load-extension=' + folder, '--disable-extensions-except=' + folder],
    });
    context.setDefaultTimeout(8000);
    await answer(context);
    const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
    const site = context.pages()[0];
    await site.goto(SITE + '/both');
    await context.addInitScript(function () {
        if (location.protocol !== 'chrome-extension:') {
            return;
        }
        const query = chrome.tabs.query.bind(chrome.tabs);
        chrome.tabs.query = async function (wanted) {
            if (!wanted.active) {
                return query(wanted);
            }
            // Without a grant Chrome keeps the address private; a real popup gets it from the press.
            const list = await query({});
            for (const tab of list) {
                if (tab.index === 0 && !(tab.url || '').startsWith('chrome-extension:')) {
                    return [{ ...tab, url: 'https://www.reader.test/both' }];
                }
            }
            return [];
        };
    });
    const opened = context.waitForEvent('page');
    await worker.evaluate(function () { return chrome.windows.create({ url: 'popup.html', width: 420, height: 720, focused: true }); });
    const popup = await opened;
    await popup.locator('#pick').waitFor();
    return { context, worker, site, popup };
}

/*
 * check_personal() -> look first, then decide; one value to adjust; and everything can be taken back
 */
async function check_personal() {
    const file = join(temp, 'recipe.json');
    const shared = { version: 2, kind: 'article', name: 'Easy text', origin: SITE, size: 22 };
    await writeFile(file, JSON.stringify(shared));
    let kit = await open_personal();
    try {
        const { popup, site, worker } = kit;
        await popup.locator('summary', { hasText: 'Open a recipe' }).click();

        // Looking changes nothing, and neither does Cancel.
        await popup.locator('#import-recipe').setInputFiles(file);
        await popup.locator('#preview dd', { hasText: SITE }).waitFor();
        assert.equal(await popup.locator('.sample p').evaluate(function (text) { return getComputedStyle(text).fontSize; }), '22px');
        assert.equal(await size_on(site), '16px');
        if (process.env.MOSS_SHOTS) {
            await popup.screenshot({ path: join(process.env.MOSS_SHOTS, 'personal-preview.png'), clip: { x: 0, y: 0, width: 292, height: 720 } });
        }
        await popup.locator('#cancel-recipe').click();
        assert.deepEqual(await worker.evaluate(function () { return chrome.storage.local.get(null); }), {}, 'nothing is kept');

        // A wrong file is refused before anything is shown.
        for (const change of [{ size: 23 }, { version: 3 }, { code: 'x' }, { origin: 'http://www.reader.test' }]) {
            await writeFile(join(temp, 'wrong.json'), JSON.stringify({ ...shared, ...change }));
            await popup.locator('#import-recipe').setInputFiles(join(temp, 'wrong.json'));
            await popup.locator('#review', { hasText: /Choose a/ }).waitFor();
            assert.equal(await popup.locator('#apply-recipe').isVisible(), false);
        }

        // Another size is chosen, and Chrome's question is first refused, then allowed.
        await popup.locator('#import-recipe').setInputFiles(file);
        await popup.locator('#preview select').selectOption('26');
        await popup.locator('#apply-recipe').click();
        await popup.waitForTimeout(1200);
        keys('Escape');
        await popup.locator('#review', { hasText: 'declined' }).waitFor();
        assert.deepEqual(await worker.evaluate(function () { return chrome.storage.local.get(null); }), {}, 'a refusal keeps nothing');
        await popup.locator('#apply-recipe').click();
        await popup.waitForTimeout(1200);
        keys('Tab', 'Return');
        await popup.locator('#review', { hasText: 'Saved for this site.' }).waitFor();
        await until_size(site, '26px');
        assert.deepEqual(await worker.evaluate(async function () { return (await chrome.permissions.getAll()).origins; }), [SITE + '/*'], 'one website only');
        assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), shared, 'the file is as it was');

        // Adjust the saved one, and go back to the size that was shared.
        await popup.locator('#rules select').selectOption('18');
        await until_size(site, '18px');
        await popup.locator('#rules button', { hasText: 'Back to the shared size, 22' }).click();
        await until_size(site, '22px');

        // The layout is not sure any more: the rule waits, and comes back with the article.
        await site.evaluate(function () { document.querySelector('article').append(document.createElement('button')); });
        await until_size(site, '16px');
        await site.evaluate(function () { document.querySelector('article button').remove(); });
        await until_size(site, '22px');
        const began = Date.now();
        await popup.locator('#rules button', { hasText: 'Pause and show' }).click();
        await until_size(site, '16px');
        console.log('     paused after ' + (Date.now() - began) + ' ms');
        await popup.locator('#rules button', { hasText: 'Resume' }).click();
        await until_size(site, '22px');

        // A section that is hidden with a saved rule is shown again when its name is used for more.
        await worker.evaluate(async function (origin) {
            const key = 'rules:' + origin;
            const rules = (await chrome.storage.local.get(key))[key];
            rules.push({ id: 'two', kind: 'stories', enabled: true, name: 'Stories' });
            await chrome.storage.local.set({ [key]: rules, unrelated: 'kept' });
        }, SITE);
        const section = site.locator('section[aria-label="Trending stories"]').first();
        await section.waitFor({ state: 'hidden' });
        for (const extra of ['<select></select>', '<div contenteditable></div>', '<div role="alert"></div>', '<form></form>']) {
            await section.evaluate(function (node, html) { node.insertAdjacentHTML('beforeend', html); }, extra);
            await section.waitFor({ state: 'visible' });
            await section.evaluate(function (node) { node.lastElementChild.remove(); });
            await section.waitFor({ state: 'hidden' });
        }
        await site.evaluate(function () { document.querySelector('main').append(document.querySelector('section').cloneNode(true)); });
        await section.waitFor({ state: 'visible' });
    } finally {
        await kit.context.close();
    }

    // After a restart the rule still works, only there, and forgetting it gives the access back.
    kit = await open_personal();
    try {
        const { context, popup, site, worker } = kit;
        await until_size(site, '22px');
        const other = await context.newPage();
        await other.goto('https://second.test/both');
        await other.waitForTimeout(500);
        assert.equal(await size_on(other), '16px', 'the second website is as it was');
        assert.ok(await other.locator('section').isVisible());
        await other.close();
        for (let left = 2; left > 0; left--) {
            await popup.locator('#rules button', { hasText: 'Forget' }).first().click();
            await popup.waitForFunction(function (wanted) {
                let count = 0;
                for (const button of document.querySelectorAll('#rules button')) {
                    count += button.textContent === 'Forget' ? 1 : 0;
                }
                return count === wanted;
            }, left - 1);
        }
        await until_size(site, '16px');
        assert.deepEqual(await worker.evaluate(async function () {
            return [(await chrome.permissions.getAll()).origins || [], await chrome.storage.local.get(null)];
        }), [[], { unrelated: 'kept' }], 'the access is gone and other data is kept');
    } finally {
        await kit.context.close();
    }
    console.log('ok   Moss Personal previews, asks, adjusts, waits, and takes everything back');
}

const PARTS = { moss: check_moss, personal: check_personal };
const only = process.env.MOSS_ONLY ? process.env.MOSS_ONLY.split(',') : Object.keys(PARTS);
try {
    for (const name of only) {
        assert.ok(Object.hasOwn(PARTS, name), 'Unknown part in MOSS_ONLY: ' + name);
        await PARTS[name]();
    }
} finally {
    await rm(temp, { recursive: true, force: true, maxRetries: 5 });
}
