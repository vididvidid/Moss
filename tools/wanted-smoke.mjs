'use strict';
/*
 * The most wanted ready-made extensions, each doing its job on a local page, and the screen that
 * arranges them by goal. YouTube and Google are stand-in pages, so this needs no internet.
 *
 * See demo-kit.mjs for the environment. MOSS_SHOTS: optional folder for pictures.
 */
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { open_moss, panel_text, press_panel } from './demo-kit.mjs';

const PAGE = `<!doctype html><html lang="en"><title>Price list: 2027</title><body style="background:#fff;user-select:none" oncontextmenu="return false">
<div id="onetrust-consent-sdk">We value your privacy</div>
<main><h1>Prices</h1><p id="words">Bonjour <a href="https://example.com/a">le monde</a>.</p>
<article class="post">A spoiler about the film</article><article class="post">A recipe</article>
<table><tr><th>Item</th><th>Price</th></tr><tr><td>Big "A"</td><td>1,200</td></tr><tr><td>=1+1</td><td>5</td></tr></table></main>
<script>document.addEventListener('copy', function (event) { event.preventDefault(); });</script>`;
const YOUTUBE = '<!doctype html><title>YouTube</title><ytd-video-renderer id="short"><a href="/shorts/1">Short</a></ytd-video-renderer><ytd-video-renderer id="video"><a href="/watch?v=1">Video</a></ytd-video-renderer>';
const GOOGLE = '<!doctype html><title>Search</title><div id="tads">An ad</div><div id="search">Links</div>';

const server = createServer(function (request, response) {
    response.setHeader('content-type', 'text/html');
    response.end(PAGE);
});
await new Promise(function (resolve) { server.listen(0, '127.0.0.1', resolve); });
const origin = 'http://127.0.0.1:' + server.address().port;
const temp = await mkdtemp(join(tmpdir(), 'moss-wanted-'));
const { context, page, home, problems } = await open_moss(join(temp, 'profile'), true);
context.setDefaultTimeout(8000);
await context.route(/^https:\/\/www\.(youtube|google)\.com\//, function (route) {
    return route.fulfill({ contentType: 'text/html', body: route.request().url().includes('youtube') ? YOUTUBE : GOOGLE });
});
await context.route(/^https:\/\/translate\.google\.com\//, function (route) { return route.fulfill({ contentType: 'text/html', body: 'ok' }); });

/*
 * only(id, address, change) — leave just this ready-made extension on. change: optional [old, new]
 * in its code, as a person would edit it.
 */
async function only(id, address, change) {
    await page.evaluate(async function ([recipe, where, edit]) {
        const { recipe_code } = await import('/src/lib/ai-site.js');
        let code = recipe_code(recipe, where);
        if (edit) {
            code = code.replace(edit[0], edit[1]);
        }
        await chrome.storage.local.set({ scripts: { [recipe]: { id: recipe, code, enabled: true, options: {}, source: null } } });
    }, [id, address, change || null]);
    await page.waitForFunction(async function (recipe) {
        const list = await chrome.userScripts.getScripts();
        return list.length > 0 && JSON.stringify(list).includes(recipe);
    }, id);
    await page.waitForTimeout(700); // a save can register it twice, and it is off in between
}

/*
 * select_words(site) — select the first paragraph like a person does
 */
async function select_words(site) {
    await site.locator('#words').click({ clickCount: 3 });
}

try {
    await page.goto(home);
    await page.locator('#extensions .extension').first().waitFor();

    // The screen: type a website, see what is made for it, choose a goal.
    await page.locator('#new').click();
    await page.locator('[data-go=site]').click();
    const cards = page.locator('#new-sites [data-recipe]');
    assert.equal(await cards.count(), 6);
    if (process.env.MOSS_SHOTS) {
        await page.screenshot({ path: join(process.env.MOSS_SHOTS, 'goals.png') });
    }
    await page.locator('#new-address').fill('youtube.com');
    assert.ok(['video_ads', 'no_shorts', 'calm_video'].includes(await cards.first().getAttribute('data-recipe')));
    await page.locator('#new-address').fill('127.0.0.1');
    await page.locator('[data-goal=save]').click();
    assert.equal(await cards.count(), 4);
    await page.locator('#new-sites .is-other').click();
    await page.locator('#new-ideas button').first().click();
    assert.match(await page.locator('#new-request').inputValue(), /old film/);
    if (process.env.MOSS_SHOTS) {
        await page.screenshot({ path: join(process.env.MOSS_SHOTS, 'ideas.png') });
    }
    await page.locator('#new-back').click();
    await page.locator('[data-go=site]').click();
    await page.locator('[data-recipe=save_table]').click();
    await page.waitForURL(/script\.html\?id=/);
    await page.waitForFunction(function () { return document.querySelector('#code').value !== ''; });
    assert.match(await page.locator('#code').inputValue(), /127\.0\.0\.1/);
    console.log('ok   Choose by website and goal, or go on to the AI');

    await page.goto(home);
    const site = await context.newPage();
    await only('save_table', origin);
    await site.goto(origin + '/');
    const saving = site.waitForEvent('download');
    await site.getByText('Save for Excel').click();
    const file = await saving;
    assert.equal(file.suggestedFilename(), 'Price list 2027.csv');
    assert.equal(await readFile(await file.path(), 'utf8'), '\ufeff"Item","Price"\r\n"Big ""A""","1,200"\r\n"\'=1+1","5"');
    console.log('ok   Save tables for Excel');

    await only('color_mood', origin);
    await site.goto(origin + '/');
    assert.equal(await site.evaluate(function () { return getComputedStyle(document.documentElement, '::after').mixBlendMode; }), 'multiply');
    await only('no_cookies', '');
    await site.goto(origin + '/');
    await site.locator('#onetrust-consent-sdk').waitFor({ state: 'hidden' });
    console.log('ok   A color mood, no cookie banners');

    await only('hide_words', origin);
    await site.goto(origin + '/');
    await press_panel(site, 'Words to hide');
    await site.keyboard.type('SPOILER');
    await site.getByText('A spoiler about').waitFor({ state: 'hidden' });
    assert.match(await panel_text(site), /1 post hidden here/);
    assert.equal(await site.getByText('A recipe').isVisible(), true);
    await site.keyboard.press('Control+A');
    await site.keyboard.press('Delete');
    await site.getByText('A spoiler about').waitFor();
    console.log('ok   Hide posts with a word, and show them again');

    await only('free_copy', origin);
    await site.goto(origin + '/');
    assert.deepEqual(await site.evaluate(function () {
        const menu = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
        const copy = new Event('copy', { bubbles: true, cancelable: true });
        document.body.dispatchEvent(menu);
        document.body.dispatchEvent(copy);
        return [menu.defaultPrevented, copy.defaultPrevented, getComputedStyle(document.body).userSelect];
    }), [false, false, 'text']);
    console.log('ok   Allow copy and right click');

    // The page forbids selecting, so these two get a page of their own.
    const readable = PAGE.replace(';user-select:none', '');
    await context.route(origin + '/read', function (route) { return route.fulfill({ contentType: 'text/html', body: readable }); });
    await only('translate_text', '');
    await site.goto(origin + '/read');
    await select_words(site);
    const opened = context.waitForEvent('page');
    await site.getByRole('button', { name: 'Translate' }).click();
    const translation = await opened;
    await translation.waitForURL(/translate\.google\.com/);
    assert.equal(new URL(translation.url()).searchParams.get('text'), 'Bonjour le monde.');
    await translation.close();
    await only('read_aloud', '');
    await site.goto(origin + '/read');
    await select_words(site);
    await site.getByRole('button', { name: 'Read aloud' }).waitFor();
    await site.getByRole('button', { name: 'Read aloud' }).click();
    console.log('ok   Translate and read aloud what is selected');

    await only('time_limit', origin, ['const MINUTES = 20;', 'const MINUTES = 0.02;']);
    await site.goto(origin + '/');
    await site.getByText('That was your time here for today').waitFor();
    if (process.env.MOSS_SHOTS) {
        await site.screenshot({ path: join(process.env.MOSS_SHOTS, 'limit.png') });
    }
    await site.getByText('5 more minutes').click();
    await site.waitForTimeout(1300);
    assert.equal(await site.getByText('That was your time here for today').count(), 0);
    console.log('ok   A time limit, and five more minutes');

    await only('auto_refresh', origin);
    await site.goto(origin + '/');
    await site.waitForTimeout(300);
    assert.match(await panel_text(site), /Off/, 'nothing happens before a choice');
    await only('auto_refresh', origin, ['GM_getValue(key, 0)', 'GM_getValue(key, 30)']);
    await site.goto(origin + '/');
    await site.waitForTimeout(300);
    assert.match(await panel_text(site), /Again in \d+ s/);
    await only('auto_refresh', origin, ['let left = Number(select.value);', 'select.value = 30; let left = 1;']);
    await site.goto(origin + '/');
    await site.waitForEvent('load');
    console.log('ok   Refresh by itself');

    // Its two commands are in the Moss menu; here the page itself presses one.
    await only('save_page', '', ["GM_registerMenuCommand('Save", "document.querySelector('h1').addEventListener('click', function () { download(file_name() + '.md', page_text(), 'text/markdown'); });\nGM_registerMenuCommand('Save"]);
    await site.goto(origin + '/read');
    const page_file = site.waitForEvent('download');
    await site.locator('h1').click();
    const text = (await readFile(await (await page_file).path(), 'utf8')).replace(origin, 'https://shop.example');
    assert.equal(text, '# Price list: 2027\n\nhttps://shop.example/read\n\n# Prices\n\nBonjour [le monde](https://example.com/a).');
    console.log('ok   Save a page as text');

    await only('no_shorts', '');
    await site.goto('https://www.youtube.com/');
    await site.locator('#short').waitFor({ state: 'hidden' });
    assert.equal(await site.locator('#video a').isVisible(), true);
    await only('plain_search', '');
    await site.goto('https://www.google.com/search?q=moss').catch(function () { /* it goes on to the plain view */ });
    await site.waitForURL(/udm=14/);
    await site.locator('#tads').waitFor({ state: 'hidden' });
    await site.goto('https://www.google.com/search?q=moss&udm=2');
    assert.match(site.url(), /udm=2$/, 'pictures stay pictures');
    console.log('ok   YouTube without Shorts, Google with only links');
    assert.deepEqual(problems, []);
} finally {
    await context.close();
    server.close();
    await rm(temp, { recursive: true, force: true, maxRetries: 5 });
}
