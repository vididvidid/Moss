'use strict';
/*
 * Going back from everything that New extension can open, in a real browser.
 * panel:  beside a website: blocks, a ready-made one, larger text, code, and the request to an AI
 * studio: in a tab of its own: every question, a tool and a website extension
 *
 * See demo-kit.mjs for the environment. MOSS_ONLY=panel,studio runs only those parts. MOSS_SHOTS:
 * optional folder for pictures.
 */
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ARTICLE, page_with } from '../tests/fixtures/articles.mjs';
import { open_moss } from './demo-kit.mjs';
import { open_panel } from './panel-kit.mjs';

const LIVE = '(document.querySelector("#live") ? document.querySelector("#live").dataset.kind : "")';
const CHOICES = 'document.querySelector("#new-extension[open] [data-recipe]") !== null && document.querySelector("[data-step=site]").offsetParent !== null';
const temp = await mkdtemp(join(tmpdir(), 'moss-back-'));

/*
 * names(page) -> the names of the extensions that Moss holds, without its two examples
 */
function names(page) {
    return page.evaluate(async function () {
        const out = [];
        for (const script of Object.values((await chrome.storage.local.get('scripts')).scripts)) {
            const name = /name:?\s+(.+)/.exec(script.code)[1];
            if (!['Fetch logger', 'Page tools'].includes(name)) {
                out.push(name);
            }
        }
        return out.sort();
    });
}

/*
 * start(name) -> { context, page, home, problems } with a made-up article on every secure website
 */
async function start(name) {
    const kit = await open_moss(join(temp, name), true);
    kit.context.setDefaultTimeout(10000);
    await kit.context.route(/^https:/, async function (route) {
        await route.fulfill({ contentType: 'text/html', body: page_with(ARTICLE) });
    });
    await kit.page.goto(kit.home);
    await kit.page.locator('#extensions .extension').first().waitFor();
    return kit;
}

/*
 * check_panel() -> nothing beside a website is a dead end
 */
async function check_panel() {
    const { context, page, home, problems } = await start('panel');
    try {
        const site = await context.newPage();
        await site.goto('https://www.reader.test/lesson');
        const popup = await context.newPage();
        await popup.addInitScript(function () {
            const query = chrome.tabs.query.bind(chrome.tabs);
            chrome.tabs.query = function (wanted) { return query(wanted.active ? { url: 'https://www.reader.test/*' } : wanted); };
        });
        await popup.goto(new URL('../popup/list.html', home).href);
        await popup.locator('#new-here').click();
        await site.bringToFront();
        const panel = await open_panel(page, /index\.html\?new=.*&tab=\d+/);
        const press = function (selector) { return panel.run('setTimeout(function () { document.querySelector(' + JSON.stringify(selector) + ').click(); }, 0)'); };
        await panel.until(CHOICES, 'The choices show');
        assert.equal(await panel.run('/Write it in your words/.test(document.querySelector(".new-card.is-other").textContent)'), true);
        assert.equal(await panel.run('/say it/i.test(document.body.textContent)'), false, 'nothing sounds like speaking');

        // Blocks that are still empty: back at once, and nothing stays behind.
        await press('#new-blocks');
        await panel.until('document.querySelector("#blocks-work") !== null && document.querySelector("#blocks-work").offsetParent !== null', 'The blocks show');
        assert.ok(await panel.run('document.querySelector("#go-back").offsetParent !== null && document.documentElement.scrollWidth <= innerWidth'), 'Back shows, and it fits');
        await panel.shot('back-blocks');
        await press('#go-back');
        await panel.until(CHOICES, 'Back from empty blocks');
        assert.deepEqual(await names(page), []);

        // Pointing at the website can be given up with a button.
        await press('#new-blocks');
        await panel.until('document.querySelector("[data-add=hide]") !== null', 'The blocks show again');
        await panel.run('document.querySelector("[data-add=hide]").click()');
        await panel.run('document.querySelector("[data-step=hide] .btn").click()');
        await panel.until('/Now press/.test(document.querySelector("#blocks-say").textContent)', 'The website can be pointed at');
        await panel.shot('back-picking');
        await press('#blocks-stop');
        await panel.until('document.querySelector("#blocks-stop").hidden && document.querySelector("#blocks-say").textContent === ""', 'Cancel stops it');

        // Changed blocks are not thrown away without a question.
        await press('#go-back');
        await panel.until('document.querySelector("#back-dialog").open', 'It asks first');
        await press('#back-dialog [value=stay]');
        await panel.until('!document.querySelector("#back-dialog").open && document.querySelector("[data-step=hide]") !== null', 'Cancel stays here');
        await press('#go-back');
        await panel.until('document.querySelector("#back-dialog").open', 'It asks again');
        await press('#back-dialog [value=remove]');
        await panel.until(CHOICES, 'Back after removing');
        assert.deepEqual(await names(page), []);

        // A ready-made one: removing it gives the website back, keeping it leaves it on.
        const filter = function () { return getComputedStyle(document.documentElement).filter; };
        const plain = await site.evaluate(filter);
        await press('[data-recipe=dark_site]');
        await panel.until(LIVE + ' === "ok"', 'Dark mode is on');
        assert.notEqual(await site.evaluate(filter), plain);
        await press('#go-back');
        await panel.until('document.querySelector("#back-dialog").open', 'It asks about dark mode');
        await panel.shot('back-ask');
        await press('#back-dialog [value=remove]');
        await panel.until(CHOICES, 'Back from dark mode');
        await site.waitForFunction(function (before) { return document.readyState === 'complete' && getComputedStyle(document.documentElement).filter === before; }, plain);
        await press('[data-recipe=dark_site]');
        await panel.until(LIVE + ' === "ok"', 'Dark mode is on again');
        await press('#go-back');
        await panel.until('document.querySelector("#back-dialog").open', 'It asks');
        await press('#back-dialog [value=keep]');
        await panel.until(CHOICES, 'Back, and it is kept');
        assert.deepEqual(await names(page), ['Dark mode for reader.test']);

        // The questions inside the New screen, one at a time.
        await press('#new-reading');
        await panel.until('document.querySelector("[data-step=reading]").offsetParent !== null', 'Larger text asks for the size');
        const lines = await panel.run('Array.from(document.querySelectorAll("#new-reading-sizes label"), function (label) { return label.offsetHeight; }).join()');
        assert.equal(lines, '44,44,44', 'each size is on one line');
        await panel.shot('back-reading');
        await press('#new-back');
        await panel.until(CHOICES, 'Back from the sizes');
        await press('.new-card.is-other');
        await panel.until('document.querySelector("#new-request").offsetParent !== null', 'The request shows');
        await panel.run('document.querySelector("#new-request").value = "Green titles"');
        await press('#new-describe button');
        await panel.until('!document.querySelector("#new-extension").open && document.querySelector("#go-back").offsetParent !== null', 'The AI card has a way back');
        await site.waitForTimeout(500);
        await panel.run('const settings = document.querySelector("#ai-settings"); if (settings.open) { settings.close(); }');
        await panel.shot('back-ai');
        await press('#go-back');
        await panel.until(CHOICES, 'Back from the AI');

        // Code, untouched.
        await press('#new-code');
        await panel.until('document.querySelector("#tabs [data-tab=code].active") !== null && document.querySelector("#tabs #go-back") !== null', 'The code shows');
        await panel.shot('back-code');
        await press('#go-back');
        await panel.until(CHOICES, 'Back from the code');
        assert.deepEqual(await names(page), ['Dark mode for reader.test']);

        // One that was there before: back to the list, and nothing is asked.
        await press('#panel-bar [data-place=library]');
        await panel.until('document.querySelector("#layout-list") !== null && document.querySelector("#extensions").childElementCount > 0', 'The extensions show');
        await panel.run('document.querySelector("#layout-list").click()');
        await panel.until('document.querySelector("a.row-open[href*=\\"&tab=\\"]") !== null', 'The list shows');
        await press('a.row-open[href*="&tab="]');
        await panel.until('document.querySelector("#tabs #go-back") !== null', 'It opens beside the website');
        await press('#go-back');
        await panel.until('document.querySelector("#panel-bar [data-place=library][aria-current]") !== null', 'Back to the extensions');
        assert.deepEqual(problems, []);
    } finally {
        await context.close();
    }
    console.log('ok   Beside a website every choice has a way back');
}

/*
 * check_studio() -> the same in a tab of its own
 */
async function check_studio() {
    const { context, page, home, problems } = await start('studio');
    try {
        const drafts = function () { return JSON.parse(localStorage.getItem('moss-studio-projects') || '["original"]').length; };
        await page.goto(new URL('../studio/index.html?new=', home).href);
        await page.locator('[data-go=site]').click();
        await page.locator('#new-address').fill('reader.test');
        await page.locator('#new-sites .is-other').click();
        await page.locator('#new-request').waitFor();
        await page.locator('#new-back').click();
        assert.equal(await page.locator('#new-address').inputValue(), 'reader.test', 'one step back, with the website still there');
        await page.locator('#new-back').click();
        await page.locator('[data-go=tool]').waitFor();
        assert.equal(await page.locator('#new-back').isVisible(), false);

        // A tool nobody changed leaves no draft; a changed one stays.
        const before = await page.evaluate(drafts);
        await page.locator('[data-go=tool]').click();
        await page.locator('[data-starter=popup]').click();
        await page.locator('#new-extension').waitFor({ state: 'hidden' });
        if (process.env.MOSS_SHOTS) {
            await page.screenshot({ path: join(process.env.MOSS_SHOTS, 'back-studio.png') });
        }
        await page.locator('#go-back').click();
        await page.locator('#new-extension[open] [data-starter=popup]').waitFor();
        assert.equal(await page.evaluate(drafts), before, 'an untouched draft goes');
        await page.locator('[data-starter=popup]').click();
        await page.locator('#name').fill('My counter');
        await page.locator('#name').blur();
        await page.locator('#go-back').click();
        await page.locator('#new-extension[open] [data-starter=popup]').waitFor();
        assert.equal(await page.evaluate(drafts), before + 1, 'a changed draft stays');

        // A website extension in the editor, then the editor opened from the list.
        await page.locator('#new-back').click();
        await page.locator('[data-go=site]').click();
        await page.locator('#new-address').fill('reader.test');
        await page.locator('[data-recipe=dark_site]').click();
        await page.waitForURL(/script\.html\?id=/);
        await page.locator('#basic-name').waitFor();
        await page.locator('#go-back').click();
        await page.locator('#back-dialog [value=keep]').click();
        await page.locator('#new-extension[open] [data-recipe=dark_site]').waitFor();
        assert.match(await page.locator('#new-address').inputValue(), /reader\.test$/);
        assert.deepEqual(await names(page), ['Dark mode for reader.test']);
        await page.goto(new URL('../studio/script.html?id=page_notes', home).href); // not there: Home
        await page.waitForURL(/dashboard/);
        const id = await page.evaluate(async function () {
            for (const script of Object.values((await chrome.storage.local.get('scripts')).scripts)) {
                if (script.code.includes('Dark mode')) {
                    return script.id;
                }
            }
            return '';
        });
        await page.goto(new URL('../studio/script.html?id=' + id, home).href);
        await page.locator('#basic-name').waitFor();
        await page.locator('#go-back').click();
        await page.waitForURL(/dashboard/);

        // The arrow fits on a phone-sized window too.
        await page.setViewportSize({ width: 390, height: 800 });
        for (const address of ['../studio/index.html', '../studio/script.html?id=' + id]) {
            await page.goto(new URL(address, home).href);
            await page.locator('#go-back').waitFor();
            assert.equal(await page.evaluate(function () { return document.documentElement.scrollWidth <= innerWidth; }), true, address);
        }
        assert.deepEqual(problems, []);
    } finally {
        await context.close();
    }
    console.log('ok   In Studio Back goes one step at a time, and keeps what was changed');
}

const PARTS = { panel: check_panel, studio: check_studio };
try {
    for (const name of process.env.MOSS_ONLY ? process.env.MOSS_ONLY.split(',') : Object.keys(PARTS)) {
        assert.ok(Object.hasOwn(PARTS, name), 'Unknown part in MOSS_ONLY: ' + name);
        await PARTS[name]();
    }
} finally {
    await rm(temp, { recursive: true, force: true, maxRetries: 5 });
}
