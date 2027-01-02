'use strict';
/*
 * Extensions made in the side panel of real websites, the way a person does it: described to an
 * AI, ready-made, and written by hand. Each is checked on the website, and every wait is timed.
 *
 * See demo-kit.mjs for the environment. MOSS_ONLY picks some, such as dark,table. The kinds marked
 * with AI run only when named there: they use the Claude Code of whoever runs this.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { caption, film, open_moss, ROOT, panel_text, pause, press_panel, VIDEO } from './demo-kit.mjs';
import { create_bridge } from './moss-bridge.js';
import { open_panel } from './panel-kit.mjs';

const KIND = 'document.querySelector("#live") ? document.querySelector("#live").dataset.kind || "" : ""';
const AI_TIME = 150000;

/*
 * timed(kit, name, wait) -> what wait() gives; how long it took goes into the report
 */
async function timed(kit, name, wait) {
    const began = Date.now();
    const result = await wait();
    kit.times.push(name + ' ' + ((Date.now() - began) / 1000).toFixed(1) + ' s');
    return result;
}

/*
 * press(kit, selector) -> press something in the panel, marked first so that a viewer sees it
 */
async function press(kit, selector) {
    const find = 'document.querySelector(' + JSON.stringify(selector) + ')';
    kit.presses++;
    if (VIDEO) {
        await kit.panel.run(find + '.scrollIntoView({ block: "center" }); ' + find + '.style.outline = "4px solid #f0a020"');
        await pause(kit.site, 700);
        await kit.panel.run(find + '.style.outline = ""');
    }
    await kit.panel.run('setTimeout(function () { ' + find + '.click(); }, 0)');
}

/*
 * start(kit, address) — open the website, then New extension from the popup, which opens beside it
 */
async function start(kit, address) {
    kit.site = await kit.context.newPage();
    await kit.site.goto(address, { waitUntil: 'load' });
    await caption(kit.site, 'Press the Moss icon, then New extension');
    await timed(kit, 'panel opens', async function () {
        await kit.page.evaluate(async function (url) {
            const { start_new } = await import('/src/studio/side_panel.js');
            const tabs = await chrome.tabs.query({ url: new URL(url).origin + '/*' });
            await start_new(tabs[0]);
        }, address);
        await kit.site.bringToFront();
        kit.panel = await open_panel(kit.page, /index\.html\?new=.*&tab=\d+/);
        await kit.panel.until('document.querySelector("#new-extension[open] [data-recipe]") !== null', 'The choices show');
    });
    await pause(kit.site, 1500);
}

/*
 * settled(kit, name) — wait for what Moss says about the extension on this website
 */
async function settled(kit, name) {
    await timed(kit, name, async function () {
        await kit.panel.until('!["", "busy"].includes(' + KIND + ')', 'Moss says how it went', 30000);
    });
    kit.said = await kit.panel.run('document.querySelector("#live-say").textContent');
    assert.equal(await kit.panel.run(KIND), 'ok', kit.said);
    await caption(kit.site, 'It is on, and it works here');
    await pause(kit.site, 2000);
}

/*
 * describe(kit, words) — say it in words to Claude Code, look at the answer and use it
 */
async function describe(kit, words) {
    await press(kit, '.new-card.is-other');
    await caption(kit.site, 'Say what you want');
    await kit.panel.run('document.querySelector("#new-request").value = ' + JSON.stringify(words));
    await pause(kit.site, 1500);
    await press(kit, '#new-describe button');
    await caption(kit.site, 'The AI is building it');
    await timed(kit, 'AI writes', async function () {
        await kit.panel.until('document.querySelector("#ai-review").open', 'The AI answers', AI_TIME);
    });
    console.log('     AI: ' + await kit.panel.run('document.querySelector("#ai-review-summary").textContent'));
    await caption(kit.site, 'Check it, then use it');
    await pause(kit.site, 3000);
    if (process.env.MOSS_SHOTS) {
        await kit.panel.shot('review');
    }
    await press(kit, '#ai-accept');
    await settled(kit, 'shows on the website');
}

/*
 * button_named(site, pattern) -> the name of a button on the website that fits, closed parts included
 */
async function button_named(site, pattern) {
    const client = await site.context().newCDPSession(site);
    const { nodes } = await client.send('Accessibility.getFullAXTree');
    await client.detach();
    for (const node of nodes) {
        if (node.role && node.role.value === 'button' && node.name && pattern.test(node.name.value)) {
            return node.name.value;
        }
    }
    return '';
}

/*
 * size_of(site, selector) -> the font size of the first match, in pixels
 */
function size_of(site, selector) {
    return site.locator(selector).first().evaluate(function (node) { return parseFloat(getComputedStyle(node).fontSize); });
}

/*
 * make_dark(kit) -> ready-made: one press turns Wikipedia dark
 */
async function make_dark(kit) {
    await start(kit, 'https://en.wikipedia.org/wiki/Moss');
    await press(kit, '[data-recipe=dark_site]');
    await settled(kit, 'shows on the website');
    const before = await kit.site.evaluate(function () { return getComputedStyle(document.documentElement).filter + getComputedStyle(document.body).backgroundColor; });
    assert.notEqual(before, 'nonergb(255, 255, 255)');
}

/*
 * make_table(kit) -> ready-made: save a table as a spreadsheet file
 */
async function make_table(kit) {
    await start(kit, 'https://en.wikipedia.org/wiki/List_of_largest_cities');
    await press(kit, '[data-goal=save]');
    await press(kit, '[data-recipe=save_table]');
    await settled(kit, 'shows on the website');
}

/*
 * make_code(kit) -> written by hand: a developer goes straight to the code
 */
async function make_code(kit) {
    await start(kit, 'https://example.com/');
    await press(kit, '#new-code');
    await kit.panel.until('document.querySelector("#tabs [data-tab=code].active") !== null', 'The code editor shows');
    await caption(kit.site, 'Or write the code yourself');
    await kit.panel.run('const field = document.querySelector("#code"); field.value = field.value.split("// ==/Moss==")[0] + ' +
        JSON.stringify('// ==/Moss==\n\nconst title = document.querySelector("p");\ntitle.textContent = "Made with Moss";\ntitle.style.color = "green";\n') +
        '; field.dispatchEvent(new Event("input"))');
    await pause(kit.site, 2000);
    await press(kit, '#save');
    await timed(kit, 'saved code shows', async function () {
        await kit.site.waitForFunction(function () { return document.querySelector("p") !== null && document.querySelector("p").textContent === "Made with Moss"; });
    });
    await press(kit, '#tabs [data-tab=basics]');
    await settled(kit, 'Moss checks it');
}

/*
 * make_news(kit) -> AI, a new look: larger text and less clutter on Hacker News
 */
async function make_news(kit) {
    await start(kit, 'https://news.ycombinator.com/');
    const before = await size_of(kit.site, '.titleline > a');
    await describe(kit, 'Make the titles much larger and hide the small grey line under each one');
    assert.ok(await size_of(kit.site, '.titleline > a') > before + 2, 'the titles are larger');
    assert.equal(await kit.site.locator('.subtext').first().isVisible(), false, 'the grey lines are gone');
}

/*
 * make_copy(kit) -> AI, a new button: copy the title and link of a Wikipedia article
 */
async function make_copy(kit) {
    await start(kit, 'https://en.wikipedia.org/wiki/Moss');
    const before = await kit.site.getByRole('button', { name: /copy/i }).count();
    await describe(kit, 'Add a button next to the article title that copies the title and the link');
    await kit.site.getByRole('button', { name: /copy/i }).first().waitFor();
    assert.ok(await kit.site.getByRole('button', { name: /copy/i }).count() > before, 'there is a new button');
}

/*
 * make_filter(kit) -> AI, a tool on the page: show only books with five stars in a practice shop
 */
async function make_filter(kit) {
    await start(kit, 'https://books.toscrape.com/');
    const before = await kit.site.locator('.product_pod:visible').count();
    await describe(kit, 'Show only the books with four stars or more');
    const after = await kit.site.locator('.product_pod:visible').count();
    const poor = await kit.site.locator('.product_pod:visible .star-rating:is(.One, .Two, .Three)').count();
    assert.ok(after > 0 && after < before && poor === 0, before + ' books, then ' + after + ', with few stars: ' + poor);
}

/*
 * open_it(kit) — press the button the extension itself added, next to the website
 */
async function open_it(kit) {
    await kit.panel.until('document.querySelector("#live-commands button") !== null', 'Its own button shows');
    await press(kit, '#live-commands button');
    await pause(kit.site, 1200);
}

/*
 * shots_differ(site, act) -> true when act() visibly changed the page
 */
async function shots_differ(site, act) {
    const before = await site.screenshot();
    await act();
    return !before.equals(await site.screenshot());
}

/*
 * make_recorder(kit) -> ready-made and complex: record the screen and get a video that plays
 */
async function make_recorder(kit) {
    await start(kit, 'https://en.wikipedia.org/wiki/Moss');
    await press(kit, '[data-goal=play]');
    await press(kit, '[data-recipe=screen_recorder]');
    await settled(kit, 'shows on the website');
    await open_it(kit);
    await press_panel(kit.site, 'Choose and record');
    for (let i = 0; i < 50 && !/Recording 0:0[1-9]/.test(await panel_text(kit.site)); i++) {
        await kit.site.waitForTimeout(200);
    }
    await kit.site.mouse.wheel(0, 500);
    await kit.site.waitForTimeout(3000);
    const saved = kit.site.waitForEvent('download');
    await press_panel(kit.site, 'Stop and save');
    const file = join(kit.temp, 'recording.webm');
    await (await saved).saveAs(file);
    const frames = Number(execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', file]).toString().trim());
    assert.ok(frames > 10, 'pictures in the video: ' + frames);
    kit.times.push(frames + ' pictures in the saved video');
    await pause(kit.site, 1500);
}

/*
 * make_snake(kit) -> ready-made and complex: a game with a screen of its own
 */
async function make_snake(kit) {
    await start(kit, 'https://example.com/');
    await press(kit, '[data-goal=play]');
    await press(kit, '[data-recipe=snake_game]');
    await settled(kit, 'shows on the website');
    await open_it(kit);
    await kit.site.waitForTimeout(500);
    const size = await kit.site.evaluate(function () { return [innerWidth, innerHeight]; });
    await kit.site.mouse.click(size[0] / 2, size[1] / 2); // the window is in the middle
    await kit.site.keyboard.press(' ');
    for (const key of ['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowRight', 'ArrowDown']) {
        await kit.site.waitForTimeout(400);
        await kit.site.keyboard.press(key);
    }
    const words = await panel_text(kit.site);
    assert.match(words, /Score \d+ · Best \d+( \||$)/, 'a round is running: ' + words);
    assert.equal(await button_named(kit.site, /^Play Snake$/), '', 'its button steps aside');
    await pause(kit.site, 2500);
}

/*
 * press_popup(own, label) — open the exported extension's real popup and press a button in it
 */
async function press_popup(own, label) {
    await own.worker.evaluate(function () { return chrome.action.openPopup(); });
    const popup = await open_panel(own.page, /popup\.html$/);
    await popup.until('document.querySelector("#list button") !== null', 'The popup has its buttons');
    await popup.run('for (const button of document.querySelectorAll("#list button")) { if (button.textContent === ' + JSON.stringify(label) + ') { setTimeout(function () { button.click(); }, 50); } }');
}

/*
 * make_vpn(kit) -> ready-made and complex: fill in a server, export, and send traffic through it
 */
async function make_vpn(kit) {
    const through = [];
    const server = createServer(function (request, response) {
        through.push(request.url);
        response.setHeader('content-type', 'text/html');
        response.end('<!doctype html><title>Through</title><body style="font:32px system-ui;padding:80px">This page came through your server.');
    });
    await new Promise(function (resolve) { server.listen(0, '127.0.0.1', resolve); });
    try {
        await start(kit, 'https://example.com/');
        await press(kit, '[data-goal=work]');
        const opened = kit.context.waitForEvent('page');
        await press(kit, '[data-recipe=proxy_switch]');
        const studio = await opened;
        await studio.locator('#own-values').getByLabel('Scheme').waitFor();
        await caption(studio, 'Fill in your server');
        await studio.locator('#own-values').getByLabel('Scheme').fill('http');
        await studio.locator('#own-values').getByLabel('Host').fill('127.0.0.1');
        await studio.locator('#own-values').getByLabel('Port').fill(String(server.address().port));
        await studio.locator('#own-values').getByLabel('Port').press('Tab');
        assert.match(await studio.locator('#code').inputValue(), /SCHEME = 'http';[^]*HOST = '127\.0\.0\.1';[^]*PORT = (?!443)\d+;/);
        if (process.env.MOSS_SHOTS) {
            await studio.screenshot({ path: join(process.env.MOSS_SHOTS, 'vpn.png') });
        }
        await pause(studio, 1500);
        await studio.locator('#save').click();
        await caption(studio, '3  Export');
        await studio.locator('#export').click();
        await studio.locator('#ex-files li').first().waitFor();
        const saved = studio.waitForEvent('download');
        await studio.locator('#ex-download').click();
        const folder = join(kit.temp, 'export');
        await (await saved).saveAs(folder + '.zip');
        execFileSync('unzip', ['-q', folder + '.zip', '-d', folder]);
        const [inside] = await readdir(folder);
        const own = await open_moss(join(kit.temp, 'profile2'), false, join(folder, inside));
        try {
            await press_popup(own, 'Connect');
            await own.page.waitForTimeout(800);
            const site = await own.context.newPage();
            await site.goto('http://shop.invalid/');
            assert.equal(await site.title(), 'Through');
            await pause(site, 2000);
            assert.ok(through.includes('http://shop.invalid/'), through.join());
            await own.page.bringToFront();
            await press_popup(own, 'Disconnect');
            await own.page.waitForTimeout(800);
            await assert.rejects(site.goto('http://shop.invalid/again'), 'switched off, the made-up address is gone again');
            kit.times.push('traffic went through the server, and stopped after Disconnect');
        } finally {
            await own.context.close();
        }
    } finally {
        server.close();
    }
}

/*
 * make_board(kit) -> AI and complex: a drawing board that fills the screen
 */
async function make_board(kit) {
    await start(kit, 'https://example.com/');
    await describe(kit, 'A drawing board with colors, brush size, an eraser, undo and a button that saves the picture');
    await open_it(kit);
    await kit.site.waitForTimeout(500);
    const box = await kit.site.evaluate(function () { return [innerWidth, innerHeight]; });
    const drew = await shots_differ(kit.site, async function () {
        await kit.site.mouse.move(box[0] * 0.35, box[1] * 0.5);
        await kit.site.mouse.down();
        for (let i = 0; i <= 20; i++) {
            await kit.site.mouse.move(box[0] * (0.35 + i * 0.015), box[1] * (0.55 + Math.sin(i / 2) * 0.1));
        }
        await kit.site.mouse.up();
    });
    assert.ok(drew, 'a line can be drawn');
    await pause(kit.site, 2500);
}

/*
 * make_memory(kit) -> AI and complex: a card game with levels, a timer and animations
 */
async function make_memory(kit) {
    await start(kit, 'https://example.com/');
    await describe(kit, 'A beautiful memory card game with emoji cards that flip, three levels, a timer, a move counter and a win screen');
    await open_it(kit);
    await kit.site.waitForTimeout(800);
    const words = await panel_text(kit.site);
    assert.match(words, /easy|level|moves|time/i, words.slice(0, 300));
    await pause(kit.site, 2500);
}

/*
 * make_blocks(kit) -> blocks, no AI and no code: point at parts of the page and change them
 */
async function make_blocks(kit) {
    await start(kit, 'https://books.toscrape.com/');
    await press(kit, '#new-blocks');
    await kit.panel.until('document.querySelector("[data-add=background]") !== null && document.querySelector("#blocks-work").offsetParent !== null', 'The blocks show');
    await caption(kit.site, 'Snap blocks together');
    await press(kit, '[data-add=background]');
    await press(kit, '[data-step=background] .btn');
    await kit.site.waitForTimeout(600);
    await caption(kit.site, 'Point at the part you mean');
    const price = await kit.site.locator('.price_color').first().boundingBox();
    await kit.site.mouse.move(price.x + 10, price.y + 8, { steps: 10 });
    await pause(kit.site, 800);
    await kit.site.mouse.click(price.x + 10, price.y + 8);
    await kit.panel.until('document.querySelector("[data-step=background] .pb-all input") !== null', 'The part is chosen');
    await press(kit, '[data-step=background] .pb-all input');
    await press(kit, '[data-add=hide]');
    await press(kit, '[data-step=hide] .btn');
    await kit.site.waitForTimeout(600);
    const note = await kit.site.locator('.alert').first().boundingBox();
    await kit.site.mouse.move(note.x + note.width - 30, note.y + 10, { steps: 10 });
    await pause(kit.site, 800);
    await kit.site.mouse.click(note.x + note.width - 30, note.y + 10);
    await kit.panel.until('document.querySelector("[data-step=hide] .btn").textContent !== "Pick on the page"', 'The second part is chosen');
    await press(kit, '#blocks-try');
    await timed(kit, 'shows on the website', async function () {
        await kit.panel.until('/It runs on|is hidden on/.test(document.querySelector("#blocks-say").textContent)', 'It works', 30000);
    });
    const colors = await kit.site.evaluate(function () {
        const found = new Set();
        for (const node of document.querySelectorAll('.price_color')) {
            found.add(getComputedStyle(node).backgroundColor);
        }
        return [...found];
    });
    assert.deepEqual(colors, ['rgb(255, 243, 196)'], 'every price is marked');
    assert.equal(await kit.site.locator('.alert').first().isVisible(), false);
    await caption(kit.site, 'It shows here at once');
    await pause(kit.site, 2000);
    if (process.env.MOSS_SHOTS) {
        await kit.panel.shot('blocks');
    }
}

/*
 * make_taught(kit) -> AI that answers with blocks, which are then changed without code
 */
async function make_taught(kit) {
    await start(kit, 'https://books.toscrape.com/');
    await describe(kit, 'Give the prices a yellow background and hide the warning at the top');
    await caption(kit.site, 'The AI made blocks: change them yourself');
    await press(kit, '#blocks-tab');
    await kit.panel.until('document.querySelector("[data-step=background] input[type=color]") !== null', 'The answer is made of blocks');
    await pause(kit.site, 1500);
    await kit.panel.run('const color = document.querySelector("[data-step=background] input[type=color]"); color.value = "#b9f5c8"; color.dispatchEvent(new Event("change"))');
    await press(kit, '#blocks-try');
    await kit.site.waitForFunction(function () {
        const price = document.querySelector('.price_color');
        return price !== null && getComputedStyle(price).backgroundColor === 'rgb(185, 245, 200)';
    });
    assert.equal(await kit.site.locator('.alert').first().isVisible(), false);
    await pause(kit.site, 2000);
    if (process.env.MOSS_SHOTS) {
        await kit.panel.shot('blocks-ai');
    }
}

/*
 * make_rush(kit) -> AI and complex: a game for one website, opened by a button on that website
 */
async function make_rush(kit) {
    await start(kit, 'https://music.youtube.com/');
    await describe(kit, 'A rhythm game called Beat Rush that I can play while I listen: notes fall in four lanes and I hit them with D, F, J and K');
    const words = await panel_text(kit.site);
    assert.match(words, /Beat Rush/, 'its button is on the website: ' + words.slice(0, 300));
    await press_panel(kit.site, await button_named(kit.site, /beat rush/i));
    await pause(kit.site, 1500);
    for (const key of ['Enter', ' ', 'd', 'f', 'j', 'k', 'd', 'j']) {
        await kit.site.keyboard.press(key);
        await kit.site.waitForTimeout(350);
    }
    if (process.env.MOSS_SHOTS) {
        await kit.site.screenshot({ path: join(process.env.MOSS_SHOTS, 'rush-playing.png') });
    }
    await press_panel(kit.site, 'Close');
    await kit.site.waitForTimeout(500);
    assert.ok(await button_named(kit.site, /beat rush/i), 'the button is back');
    await pause(kit.site, 1500);
}

const KINDS = [
    ['dark', 'Dark Wikipedia, ready-made', make_dark, false],
    ['table', 'Save a table, ready-made', make_table, false],
    ['code', 'Written by hand', make_code, false],
    ['blocks', 'Marked prices, with blocks', make_blocks, false],
    ['news', 'Calmer Hacker News, with AI', make_news, true],
    ['copy', 'Copy button on Wikipedia, with AI', make_copy, true],
    ['filter', 'Only well-rated books, with AI', make_filter, true],
    ['taught', 'Blocks written by the AI, then changed by hand', make_taught, true],
    ['rush', 'Beat Rush for YouTube Music, with AI', make_rush, true],
    ['recorder', 'Screen recorder, ready-made', make_recorder, false],
    ['snake', 'Snake, ready-made', make_snake, false],
    ['vpn', 'VPN switch with your own server, ready-made', make_vpn, false],
    ['board', 'Drawing board, with AI', make_board, true],
    ['memory', 'Memory card game, with AI', make_memory, true],
];

/*
 * run_kind(kind) -> make one in a browser of its own, and report how it went and how long it took
 */
async function run_kind([id, title, make, with_ai]) {
    const temp = await mkdtemp(join(tmpdir(), 'moss-beside-demo-'));
    // Chrome's own "what to share" window cannot be pressed by a script, so it picks the screen by itself.
    const kit = { ...await open_moss(join(temp, 'profile'), true, ROOT, [], ['--auto-select-desktop-capture-source=Entire screen']), temp, times: [], presses: 1, said: '' };
    kit.context.setDefaultTimeout(20000);
    const pairing = 'demo-' + crypto.randomUUID();
    const bridge = with_ai ? create_bridge(pairing, {}) : null;
    const stop = VIDEO ? film(join(VIDEO, 'beside-' + id + '.mp4')) : null;
    try {
        await kit.page.goto(kit.home);
        if (with_ai) {
            await new Promise(function (resolve) { bridge.listen(0, '127.0.0.1', resolve); });
            await kit.page.evaluate(async function ([url, key]) {
                await (await import('/src/lib/ai-providers.js')).save_connection('claude_code', { base_url: url, remember: false }, key);
            }, ['http://127.0.0.1:' + bridge.address().port, pairing]);
        }
        await make(kit);
        await pause(kit.site, 1500);
        if (process.env.MOSS_SHOTS) {
            await kit.site.screenshot({ path: join(process.env.MOSS_SHOTS, 'made-' + id + '.png') });
        }
        console.log('ok   ' + title + ': ' + kit.presses + ' presses, ' + kit.times.join(', '));
        return true;
    } catch (error) {
        console.log('FAIL ' + title + ': ' + kit.times.join(', ') + '\n     ' + error.message.slice(0, 600));
        return false;
    } finally {
        if (stop !== null) {
            await stop();
        }
        await kit.context.close();
        if (bridge !== null) {
            bridge.close();
        }
        await rm(temp, { recursive: true, force: true, maxRetries: 5 });
    }
}

const only = process.env.MOSS_ONLY ? process.env.MOSS_ONLY.split(',') : null;
for (const kind of KINDS) {
    if (only ? only.includes(kind[0]) : !kind[3]) {
        if (!(await run_kind(kind))) {
            process.exitCode = 1;
        }
    }
}
