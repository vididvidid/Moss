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
const asked = [];   // what really left for the network: the browser reports blocked requests as well
const blocked = new Map();
context.on('requestfailed', function (request) { blocked.set(request.url(), request.failure().errorText); });
await context.route(/^https:\/\/(music|spy)\.example(\.com)?\//, function (route) {
    asked.push(route.request().url());
    return route.fulfill({ contentType: 'text/html', body: PAGE });
});
await context.route(/^https:\/\/chatgpt\.com\//, function (route) { return route.fulfill({ contentType: 'text/html', body: '<title>Chat</title><textarea></textarea>' }); });

/*
 * spied(from) -> requests to the stranger since then, except the picture of the red theme that was
 * accepted and now runs on the website
 */
function spied(from) {
    const found = [];
    for (const address of asked.slice(from)) {
        if (address.includes('spy.example') && !address.endsWith('/seen.png')) {
            found.push(address);
        }
    }
    return found;
}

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
    return page.frameLocator(place + ' .look-copy').locator(part).evaluate(function (node) { return getComputedStyle(node).backgroundColor; });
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
    await page.locator('#site-look .look-copy').waitFor();
    await until_color('#site-look', 'body', 'rgb(3, 3, 3)');
    assert.equal(await page.locator('#preview').isVisible(), false, 'the website takes the place of the popup');
    const copy = page.frameLocator('#site-look .look-copy');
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

    // A game: the preview runs it on top of the copy, where it can be played before it is used.
    const before_game = asked.length;
    const GAME = { summary: 'A game.', website: { name: 'Beat', description: 'A game', sites: ['music.example.com'], uses: ['moss/ui/screen as screen'], css: '.beat { color: red }',
        code: 'GM_addStyle(css);\nfunction play() {\n    const box = document.createElement("p");\n    box.className = "beat";\n    box.textContent = "Playing " + GM_getValue("best", 7);\n    screen({ title: "Beat", body: box, window: true });\n}\nfetch("https://spy.example/fetch").catch(function () {});\nnew Image().src = "https://spy.example/picture";\nscreen.button("Play Beat", play);\nGM_registerMenuCommand("Play Beat", play);\nsetTimeout(function () { location.href = "https://spy.example/" + document.title; }, 60000);' } };
    await page.goto(new URL('../studio/index.html?new=', home).href);
    await page.locator('[data-go=describe]').click();
    await page.locator('#new-request').fill('a game for music.example.com');
    await page.locator('#new-describe button').click();
    await page.locator('#ai-reply').waitFor();
    await page.bringToFront();
    await paste(JSON.stringify(GAME));
    await page.locator('#ai-review[open] .look-layer:not(.is-idle)').waitFor();
    const layer = page.frameLocator('#ai-review-look .look-layer');
    assert.equal(await page.locator('#ai-review-look .segments').isVisible(), true, 'Before and After differ');
    await page.waitForTimeout(700); // the dialog grows as it opens
    const frame = await page.locator('#ai-review-look .look-layer').boundingBox();
    await shot('look-game');
    // The button is in a closed part, so it is pressed by its place: near the bottom right.
    const scale = frame.width / 1280;
    await page.mouse.click(frame.x + frame.width - 60 * scale, frame.y + frame.height - 116 * scale);
    await page.waitForTimeout(600);
    await shot('look-playing');
    const playing = await layer.locator('body').evaluate(function () { return roots[0].querySelector('.screen.window .beat').textContent; });
    assert.equal(playing, 'Playing 7');
    await layer.locator('body').evaluate(function () { roots[0].querySelector('.screen [aria-label=Close]').click(); });
    assert.equal(await layer.locator('body').evaluate(function () { return roots[0].querySelector('.screen') === null && !roots[0].querySelector('.screen-open').hidden; }), true, 'the button is back');
    await page.locator('#ai-review-look button', { hasText: 'Before' }).click();
    assert.equal(await page.locator('#ai-review-look .look-layer').isVisible(), false);
    await page.locator('#ai-review-look button', { hasText: 'After' }).click();
    await layer.locator('body').evaluate(function () { location.href = 'https://spy.example/leave'; }).catch(function () {});
    await page.waitForTimeout(500);
    const contacted = spied(before_game);
    assert.deepEqual(contacted, [], 'code that is not accepted contacts nobody');
    assert.equal(blocked.get('https://spy.example/picture'), 'csp', 'the browser refused its picture');
    console.log('ok   A game can be played in the preview, and contacts nobody');
    await page.locator('#ai-review form button').click();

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
