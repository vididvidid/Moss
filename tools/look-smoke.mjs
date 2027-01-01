'use strict';
/*
 * Seeing a design before it is used: Studio shows the website a request is about, an answer
 * pasted from a chat is mended and shown on that website, and its colors change with a press.
 * The website is a stand-in, so this needs no internet.
 *
 * See demo-kit.mjs for the environment. MOSS_SHOTS: optional folder for pictures.
 */
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { open_moss } from './demo-kit.mjs';

const ADDRESS = 'https://music.example.com/';
const PAGE = `<!doctype html><html><head><title>Music</title>
<style>body { margin: 0; background: #030303; color: #fff; font: 18px sans-serif } nav { padding: 24px; background: #212121 } main { padding: 32px } .row { display: flex; gap: 16px } .row div { width: 200px; height: 200px; border-radius: 12px; background: #345 }</style></head>
<body onload="document.body.dataset.ran = 'yes'"><nav>Music <input id="search" value="private words"></nav><main><h1>Listen again</h1><div class="row"><div></div><div></div><div></div></div><music-card></music-card></main>
<script>const inside = document.querySelector('music-card').attachShadow({ mode: 'open' }); inside.innerHTML = '<p id="inside">From a web part</p>';
const sheet = new CSSStyleSheet(); sheet.replaceSync('p { letter-spacing: 3px }'); inside.adoptedStyleSheets = [sheet];</script></body></html>`;
const ANSWER = {
    summary: 'Turns the website red.',
    website: {
        name: 'Red mode', description: 'A red theme', sites: ['music.example.com'], early: true,
        css: '/* Deep red */\nbody { background: #190306 !important; }\nnav { background: #480b13 url(https://spy.example/seen.png) !important; }\n[role=\'button\']:hover, * { scrollbar-color: #851326 #190306; }',
        code: 'const style = GM_addStyle(css);\nGM_registerMenuCommand(`Red mode`, function () { style.disabled = !style.disabled; });',
    },
};
// What ChatGPT's copied text looked like for a real person.
const COPIED = JSON.stringify(ANSWER).replaceAll('*', '\\*').replaceAll('`', '\\`').replaceAll(']:', ']\\:') + '&#x20;';

const temp = await mkdtemp(join(tmpdir(), 'moss-look-'));
const { context, page, home, problems } = await open_moss(join(temp, 'profile'), true);
context.setDefaultTimeout(10000);
await context.grantPermissions(['clipboard-read', 'clipboard-write']);
const asked = [];
context.on('request', function (request) { asked.push(request.url()); });
await context.route(/^https:\/\/(music|spy)\.example(\.com)?\//, function (route) { return route.fulfill({ contentType: 'text/html', body: PAGE }); });
await context.route(/^https:\/\/chatgpt\.com\//, function (route) { return route.fulfill({ contentType: 'text/html', body: '<title>Chat</title><textarea></textarea>' }); });

/*
 * shot(name) — keep a picture when MOSS_SHOTS is set
 */
async function shot(name) {
    if (process.env.MOSS_SHOTS) {
        await page.waitForTimeout(400);
        await page.screenshot({ path: join(process.env.MOSS_SHOTS, name + '.png') });
    }
}

/*
 * paste(text) — paste into the answer box with the keyboard
 */
async function paste(text) {
    await page.evaluate(function (words) { return navigator.clipboard.writeText(words); }, text);
    await page.locator('#ai-reply').click();
    await page.keyboard.press('Control+V');
}

/*
 * color_in(place, part) -> the background of a part in the copy shown there
 */
async function color_in(place, part) {
    return page.frameLocator(place + ' iframe').locator(part).evaluate(function (node) { return getComputedStyle(node).backgroundColor; });
}

/*
 * until_color(place, part, color) — wait for that background
 */
async function until_color(place, part, color) {
    let now = '';
    for (let i = 0; i < 60 && now !== color; i++) {
        now = await color_in(place, part);
        await page.waitForTimeout(100);
    }
    assert.equal(now, color);
}

try {
    await page.goto(home);
    await page.locator('#extensions .extension').first().waitFor();
    await page.evaluate(async function () {
        const providers = await import('/src/lib/ai-providers.js');
        await providers.save_connection('chatgpt_chat', {}, '');
    });
    const site = await context.newPage();
    await site.goto(ADDRESS);
    await site.locator('#search').fill('typed by me');
    await page.bringToFront();

    await page.locator('#new').click();
    await page.locator('[data-go=describe]').click();
    await page.locator('#new-request').fill('red mode for music.example.com');
    await page.locator('#new-describe button').click();
    await page.locator('#site-look iframe').waitFor();
    await until_color('#site-look', 'body', 'rgb(3, 3, 3)');
    assert.equal(await page.locator('#preview').isVisible(), false, 'the website takes the place of the popup');
    const copy = page.frameLocator('#site-look iframe');
    assert.equal(await copy.locator('body').getAttribute('data-ran'), 'yes', 'as the page was');
    assert.equal(await copy.locator('body').getAttribute('onload'), null);
    assert.equal(await copy.locator('script').count(), 0);
    assert.equal(await copy.locator('#search').inputValue(), '', 'nothing typed is in the copy');
    assert.equal(await copy.locator('#inside').evaluate(function (node) { return getComputedStyle(node).letterSpacing; }), '3px');
    await shot('look-studio');
    console.log('ok   Studio shows the website the request is about');

    for (const other of context.pages()) {
        if (other !== page && other !== site) {
            await other.close();
        }
    }
    await page.bringToFront();
    await paste(COPIED);
    await page.locator('#ai-review[open]').waitFor().catch(async function () {
        throw new Error('The answer did not open. Studio says: ' + await page.locator('#ai-status').innerText());
    });
    await until_color('#ai-review-look', 'body', 'rgb(25, 3, 6)');
    await shot('look-review');
    await page.locator('#ai-review-look button', { hasText: 'Before' }).click();
    await until_color('#ai-review-look', 'body', 'rgb(3, 3, 3)');
    await page.locator('#ai-review-look button', { hasText: 'After' }).click();
    await until_color('#ai-review-look', 'nav', 'rgb(72, 11, 19)');
    assert.ok(!asked.join(' ').includes('spy.example'), 'a design that is not accepted contacts nobody');
    console.log('ok   A messy pasted answer is mended, and seen before it is used');

    await page.locator('#ai-accept').click();
    await page.waitForURL(/script\.html\?id=/);
    await until_color('#site-look', 'body', 'rgb(25, 3, 6)');
    await shot('look-editor');
    await page.locator('#colors input').first().evaluate(function (input) {
        input.value = '#002244';
        input.dispatchEvent(new Event('input'));
        input.dispatchEvent(new Event('change'));
    });
    await until_color('#site-look', 'body', 'rgb(0, 34, 68)');
    assert.match(await page.locator('#code').inputValue(), /body \{ background: #002244 !important/);
    console.log('ok   One press changes a color everywhere');

    // A really broken answer: plain words, and a note for the chat is ready.
    await page.locator('#ai-request').fill('darker');
    await page.locator('#ai-build').click();
    await page.locator('#ai-reply').waitFor();
    await page.bringToFront();
    await paste('{"summary": "half an ans');
    await page.waitForFunction(function () { return /mistake|correct it/.test(document.querySelector('#ai-status').textContent); });
    console.log('ok   A broken answer says what to do');
    assert.deepEqual(problems, []);
} finally {
    await context.close();
    await rm(temp, { recursive: true, force: true, maxRetries: 5 });
}
