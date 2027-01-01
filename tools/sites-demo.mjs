'use strict';
/*
 * Makes the ready-made website extensions the way a customer would and checks each on the real
 * website it is for: 1 Make, 2 Use, 3 Export. Needs the internet, so it is a separate check:
 * a failure can also mean that a website changed or was unreachable.
 *
 * See demo-kit.mjs for the environment. MOSS_ONLY picks some, such as dark,youtube. "ai" runs only
 * when named: it asks the Claude Code installed on this computer for a dark Codeforces.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GOALS } from '../src/lib/recipe_goals.js';
import { caption, film, open_moss, panel_text, pause, press, press_panel, VIDEO } from './demo-kit.mjs';
import { create_bridge } from './moss-bridge.js';

const AT_ONCE = VIDEO ? 1 : 4;
const WATCH = 'https://www.youtube.com/watch?v=jNQXAC9IVRw';
const SHEET = 'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit';

/*
 * make(kit, recipe, site) -> step 1: New extension, say which website, choose
 */
async function make(kit, recipe, site) {
    const { page } = kit;
    await page.goto(kit.home);
    await page.locator('#extensions .extension').first().waitFor();
    await caption(page, '1  Make');
    await press(page, page.locator('#new'));
    await page.locator('#new-extension[open]').waitFor();
    await press(page, page.locator('[data-go=site]'));
    if (site) {
        await page.locator('#new-address').pressSequentially(site, { delay: VIDEO ? 40 : 0 });
    }
    const card = page.locator(`[data-recipe=${recipe}]`);
    for (const goal of GOALS) {
        if (goal.recipes.includes(recipe) && !await card.isVisible()) {
            await press(page, page.locator(`[data-goal=${goal.id}]`));
        }
    }
    await press(page, card);
    await page.waitForURL(/script\.html\?id=/);
    await page.locator('#basic-name').waitFor();
    await pause(page, 900);
}

/*
 * use(kit) -> step 2
 */
async function use(kit) {
    await caption(kit.page, '2  Use');
    await press(kit.page, kit.page.locator('#use'));
    await kit.page.getByText(/^It is on\./).waitFor();
    await pause(kit.page, 600);
}

/*
 * export_it(kit) -> step 3: the manifest of the downloaded extension
 */
async function export_it(kit) {
    const { page } = kit;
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
 * visit(kit, address, text) -> the real website in a tab of its own
 */
async function visit(kit, address, text) {
    const tab = await kit.context.newPage();
    await tab.goto(address, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await tab.waitForTimeout(1500);
    await caption(tab, text);
    return tab;
}

/*
 * brightness(tab) -> average lightness of what is on the screen, 0 black to 255 white
 */
async function brightness(tab) {
    const shot = (await tab.screenshot()).toString('base64');
    const blank = await tab.context().newPage();
    const value = await blank.evaluate(async function (data) {
        const picture = await createImageBitmap(await (await fetch('data:image/png;base64,' + data)).blob());
        const canvas = new OffscreenCanvas(64, 64);
        const pen = canvas.getContext('2d');
        pen.drawImage(picture, 0, 0, 64, 64);
        const points = pen.getImageData(0, 0, 64, 64).data;
        let total = 0;
        for (let i = 0; i < points.length; i += 4) {
            total += (points[i] + points[i + 1] + points[i + 2]) / 3;
        }
        return total / 4096;
    }, shot);
    await blank.close();
    await tab.bringToFront();
    return value;
}

/*
 * wait_for_text(tab, pattern) -> resolves once the page or its panel shows the text
 */
async function wait_for_text(tab, pattern) {
    let text = '';
    for (let attempt = 0; attempt < 60; attempt++) {
        text = await panel_text(tab);
        if (pattern.test(text)) {
            return text;
        }
        await tab.waitForTimeout(250);
    }
    throw new Error('Never showed ' + pattern + '. It shows: ' + text.slice(-400));
}

/*
 * make_dark(kit) -> Hacker News, bright before and dark after
 */
async function make_dark(kit) {
    const address = 'https://news.ycombinator.com/';
    const tab = await visit(kit, address, 'Hacker News today');
    await tab.locator('.titleline').first().waitFor();
    const before = await brightness(tab);
    await tab.close();
    await make(kit, 'dark_site', 'news.ycombinator.com');
    await use(kit);
    const after_tab = await visit(kit, address, 'Now it is dark');
    await after_tab.locator('.titleline').first().waitFor();
    const after = await brightness(after_tab);
    assert.ok(before > 180 && after < 90, 'brightness ' + before + ' -> ' + after);
    await pause(after_tab, 1500);
    return export_it(kit);
}

/*
 * make_youtube(kit) -> ad places are hidden, and a video ad is cut short. Whether YouTube shows an
 * ad is up to YouTube, so the player is marked as playing one, the way YouTube marks it.
 */
async function make_youtube(kit) {
    await make(kit, 'video_ads', '');
    await use(kit);
    const tab = await visit(kit, WATCH, 'A simulated ad is hidden and skipped');
    await tab.locator('.html5-video-player video').waitFor({ state: 'attached', timeout: 20000 });
    await tab.waitForFunction(function () { return document.querySelector('.html5-video-player video').duration > 0; }, null, { timeout: 20000 });
    const result = await tab.evaluate(async function () {
        const slot = document.createElement('ytd-ad-slot-renderer');
        slot.textContent = 'ad';
        document.body.append(slot);
        const player = document.querySelector('.html5-video-player');
        const video = player.querySelector('video');
        const muted = video.muted;
        player.classList.add('ad-showing');
        await new Promise(function (resolve) { setTimeout(resolve, 900); });
        const left = video.duration - video.currentTime;
        const quiet = video.muted;
        player.classList.remove('ad-showing');
        await new Promise(function (resolve) { setTimeout(resolve, 900); });
        const hidden = getComputedStyle(slot).display === 'none';
        slot.remove();
        return { hidden, left, quiet, sound_back: video.muted === muted };
    });
    assert.ok(result.hidden && result.left < 1 && result.quiet && result.sound_back, JSON.stringify(result));
    await pause(tab, 1500);
    return export_it(kit);
}

/*
 * make_sheet(kit) -> totals from a real Google Sheet
 */
async function make_sheet(kit) {
    await make(kit, 'sheet_summary', '');
    await use(kit);
    const tab = await visit(kit, SHEET, 'A real Google Sheet');
    await press_panel(tab, 'Summarize');
    await wait_for_text(tab, /30 rows, 6 columns/);
    await pause(tab, 2000);
    return export_it(kit);
}

/*
 * make_notes(kit) -> a note that is still there after a reload
 */
async function make_notes(kit) {
    await make(kit, 'page_notes', '');
    await use(kit);
    const tab = await visit(kit, 'https://en.wikipedia.org/wiki/Moss', 'Write a note on Wikipedia');
    await press_panel(tab, 'Note');
    await tab.keyboard.type('Read the part about peat again', { delay: VIDEO ? 40 : 0 });
    await tab.waitForTimeout(800);
    await tab.reload({ waitUntil: 'domcontentloaded' });
    await caption(tab, 'Still there after a reload');
    await wait_for_text(tab, /Read the part about peat again/);
    await pause(tab, 1500);
    return export_it(kit);
}

/*
 * make_price(kit) -> the price of a book in a practice shop
 */
async function make_price(kit) {
    await make(kit, 'price_watch', 'books.toscrape.com');
    await use(kit);
    const tab = await visit(kit, 'https://books.toscrape.com/catalogue/a-light-in-the-attic_1000/index.html', 'A shop page');
    await wait_for_text(tab, /Now: \D*51\.77/);
    await pause(tab, 1500);
    return export_it(kit);
}

/*
 * make_speed(kit) -> a YouTube video at one and a quarter times its speed
 */
async function make_speed(kit) {
    await make(kit, 'video_speed', '');
    await use(kit);
    const tab = await visit(kit, WATCH, 'Faster, on any video');
    await press_panel(tab, 'Faster');
    await tab.waitForFunction(function () { return document.querySelector('video').playbackRate === 1.25; });
    await pause(tab, 1500);
    return export_it(kit);
}

/*
 * make_read(kit) -> larger text on Hacker News discussions or Wikipedia
 */
async function make_read(kit) {
    await make(kit, 'easy_read', 'wikipedia.org');
    await use(kit);
    const tab = await visit(kit, 'https://en.wikipedia.org/wiki/Moss', 'Larger text, more space');
    const size = await tab.locator('#mw-content-text p').nth(3).evaluate(function (node) { return parseFloat(getComputedStyle(node).fontSize); });
    assert.ok(size > 17, 'font size ' + size);
    await pause(tab, 1500);
    return export_it(kit);
}

/*
 * make_replies(kit) -> a short code typed into Wikipedia's search box
 */
async function make_replies(kit) {
    await make(kit, 'quick_replies', '');
    await use(kit);
    const tab = await visit(kit, 'https://en.wikipedia.org/wiki/Special:Search', 'Type ;ty in any text box');
    const box = tab.locator('input[name=search]:visible').last();
    await box.click();
    await tab.keyboard.type('Hello! ;ty', { delay: VIDEO ? 90 : 10 });
    await tab.waitForFunction(function () {
        return document.activeElement.value === 'Hello! Thank you for your message. I will get back to you soon.';
    });
    await pause(tab, 1500);
    return export_it(kit);
}

/*
 * make_words(kit) -> a word list marked in an article
 */
async function make_words(kit) {
    await make(kit, 'word_list', '');
    await use(kit);
    const tab = await visit(kit, 'https://en.wikipedia.org/wiki/Moss', 'Words to learn are marked');
    await press_panel(tab, 'Words to learn');
    await tab.keyboard.type('spores, leaves', { delay: VIDEO ? 60 : 0 });
    await wait_for_text(tab, /[1-9]\d* found on this page/);
    await pause(tab, 1500);
    return export_it(kit);
}

/*
 * make_calm(kit) -> YouTube without its suggestions
 */
async function make_calm(kit) {
    await make(kit, 'calm_video', '');
    await use(kit);
    const tab = await visit(kit, WATCH, 'No suggestions, no Shorts');
    const list = tab.locator('ytd-watch-next-secondary-results-renderer').first();
    await list.waitFor({ state: 'attached', timeout: 20000 });
    assert.equal(await list.isVisible(), false);
    assert.ok(await tab.locator('.html5-video-player').first().isVisible());
    await pause(tab, 1500);
    return export_it(kit);
}

/*
 * make_inspector(kit) -> the style of a headline
 */
async function make_inspector(kit) {
    await make(kit, 'style_inspector', '');
    await use(kit);
    const tab = await visit(kit, 'https://news.ycombinator.com/', 'Click any part to see its style');
    await press_panel(tab, 'Pick');
    const link = tab.locator('.titleline > a').first();
    await link.hover();
    await pause(tab, 700);
    await link.click();
    await wait_for_text(tab, /Font: [\d.]+px/);
    assert.equal(new URL(tab.url()).host, 'news.ycombinator.com');
    await pause(tab, 1800);
    return export_it(kit);
}

/*
 * make_hide(kit) -> hide a part of a website, chosen by editing one line
 */
async function make_hide(kit) {
    await make(kit, 'hide_parts', 'news.ycombinator.com');
    const { page } = kit;
    await press(page, page.locator('.detail-switch [data-detail=all]'));
    await press(page, page.locator('#tabs [data-tab=code]'));
    await page.locator('#code').evaluate(function (node) {
        node.value = node.value.replace('.newsletter-popup {', '.newsletter-popup, .subtext {');
        node.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await caption(page, 'Add the part to hide');
    await use(kit);
    const tab = await visit(kit, 'https://news.ycombinator.com/', 'The small print is gone');
    assert.equal(await tab.locator('.subtext').first().isVisible(), false);
    await pause(tab, 1500);
    return export_it(kit);
}

/*
 * make_proxy(kit) -> Chrome allows this only as its own extension, and Moss says so
 */
async function make_proxy(kit) {
    const { page } = kit;
    await make(kit, 'proxy_switch', '');
    await caption(page, 'Needs your own server');
    await page.locator('#ready-text').getByText(/starts working after 3 Export/).waitFor();
    await pause(page, 1500);
    const manifest = await export_it(kit);
    assert.ok(manifest.permissions.includes('proxy'), JSON.stringify(manifest.permissions));
    return manifest;
}

/*
 * make_with_ai(kit) -> the request in plain words, built by Claude Code and seen on Codeforces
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
        await page.locator('#new-request').pressSequentially('dark mode for https://codeforces.com', { delay: VIDEO ? 45 : 0 });
        await press(page, page.locator('#new-describe button'));
        await caption(page, 'Claude Code is building it');
        await page.locator('#ai-review[open]').waitFor({ timeout: 150000 });
        console.log('AI says: ' + await page.locator('#ai-review-summary').textContent());
        await caption(page, 'Check it, then use it');
        await pause(page, 2000);
        await press(page, page.locator('#ai-accept'));
        await page.waitForURL(/script\.html\?id=/);
        await page.locator('#basic-name').waitFor();
        await use(kit);
        const tab = await visit(kit, 'https://codeforces.com/problemset', 'Codeforces is dark');
        // Codeforces sometimes shows a bot check instead. That page proves nothing, so it fails here.
        await tab.locator('table.problems').waitFor();
        const after = await brightness(tab);
        assert.ok(after < 100, 'brightness ' + after);
        await pause(tab, 1800);
        return await export_it(kit);
    } finally {
        bridge.close();
    }
}

const KINDS = [
    ['dark', 'Dark mode (Accessibility)', make_dark],
    ['youtube', 'YouTube ad remover (Privacy)', make_youtube],
    ['sheet', 'Google Sheets helper (Workflow)', make_sheet],
    ['notes', 'Page notes (Workflow)', make_notes],
    ['price', 'Price history (Shopping)', make_price],
    ['speed', 'Video speed (Entertainment)', make_speed],
    ['read', 'Easier reading (Accessibility)', make_read],
    ['replies', 'Quick replies (Communication)', make_replies],
    ['words', 'Word highlighter (Education)', make_words],
    ['calm', 'Calm YouTube (Well-being)', make_calm],
    ['inspector', 'Style inspector (Developer Tools)', make_inspector],
    ['hide', 'Remove clutter (Tools)', make_hide],
    ['proxy', 'Proxy switch (Privacy)', make_proxy],
    ['ai', 'Dark Codeforces, built with AI', make_with_ai],
];

/*
 * run_kind(kind, temp) -> make, use, check and export one
 */
async function run_kind(kind, temp) {
    const folder = join(temp, kind[0]);
    await mkdir(folder);
    const kit = await open_moss(join(folder, 'profile'), true);
    kit.temp = folder;
    kit.context.setDefaultTimeout(15000);
    const stop = VIDEO ? film(join(VIDEO, kind[0] + '.mp4')) : null;
    try {
        const manifest = await kind[2](kit);
        await pause(kit.page, 800);
        assert.ok(manifest.name);
        assert.deepEqual(kit.problems, []);
    } finally {
        if (stop !== null) {
            await stop();
        }
        await kit.context.close();
    }
}

const temp = await mkdtemp(join(tmpdir(), 'moss-sites-'));
const only = process.env.MOSS_ONLY ? process.env.MOSS_ONLY.split(',') : null;
const waiting = [];
for (const kind of KINDS) {
    if (only === null ? kind[0] !== 'ai' : only.includes(kind[0])) {
        waiting.push(kind);
    }
}
let failures = 0;

/*
 * take_turns() -> work through what is left
 */
async function take_turns() {
    while (waiting.length) {
        const kind = waiting.shift();
        try {
            await run_kind(kind, temp);
            console.log(kind[1] + ': made, used on the real website and exported.');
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
    await rm(temp, { recursive: true, force: true });
}
