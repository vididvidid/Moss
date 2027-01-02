'use strict';
/*
 * Makes the pictures for the Chrome Web Store from Moss itself, so that they show this version.
 *
 *     xvfb-run -a node tools/store-pictures.mjs <folder>
 *
 * See demo-kit.mjs for the environment. The website in them is made up and nothing is loaded from
 * the internet. In the first picture the page and the side panel are put next to each other, as
 * Chrome shows them, because a browser check can't take both in one picture.
 */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { site_code } from '../src/lib/ai-site.js';
import { RECIPES } from '../src/lib/site-recipes.js';
import { open_moss, ROOT } from './demo-kit.mjs';
import { open_panel } from './panel-kit.mjs';

const SITE = 'https://www.garden.example';
// What the home screen holds: a ready-made extension and its folder
const HOME = [
    ['dark_site', 'Reading'], ['easy_read', 'Reading'], ['read_aloud', 'Reading'], ['page_notes', 'Reading'],
    ['hide_parts', 'Calm web'], ['no_cookies', 'Calm web'], ['hide_words', 'Calm web'], ['time_limit', 'Calm web'],
    ['save_table', 'Work'], ['save_page', 'Work'], ['quick_replies', 'Work'], ['word_list', 'Study'], ['video_speed', 'Study'], ['snake_game', 'Play'],
];
const ARTICLE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>A garden on a window sill</title><style>
body{margin:0;font:16px/1.6 Georgia,serif;color:#26302a;background:#fff}header{padding:18px 40px;border-bottom:1px solid #ddd;font:700 20px sans-serif}
main{max-width:700px;padding:28px 40px}h1{font-size:34px;line-height:1.2;margin:0 0 18px}img{display:block;width:100%;height:190px;object-fit:cover;border-radius:6px}
</style></head><body><header>The Small Garden</header><main><article><h1>A garden on a window sill</h1>
<img alt="" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 700 190'%3E%3Crect width='700' height='190' fill='%23cfe6ee'/%3E%3Cpath d='M0 150h700v40H0z' fill='%23b98b62'/%3E%3Cg fill='%23c8643c'%3E%3Cpath d='M110 100h90l-12 60h-66zM305 100h90l-12 60h-66zM500 100h90l-12 60h-66z'/%3E%3C/g%3E%3Cg fill='%234f9a5b'%3E%3Cellipse cx='135' cy='72' rx='18' ry='34'/%3E%3Cellipse cx='172' cy='66' rx='18' ry='40'/%3E%3Cellipse cx='350' cy='62' rx='42' ry='42'/%3E%3Cellipse cx='525' cy='74' rx='16' ry='32'/%3E%3Cellipse cx='562' cy='60' rx='16' ry='46'/%3E%3C/g%3E%3C/svg%3E">
<p>You don't need a yard to grow something. A bright window, three pots and a little water are enough to begin.</p>
<p>Start with mint or basil. They grow fast, and they forgive a day when you forget them.</p>
<p>Turn the pots once a week, so that every side gets its share of the light.</p></article></main></body></html>`;

/*
 * store_home(page) — add the ready-made extensions of HOME, switched on
 */
async function store_home(page) {
    const list = [];
    for (const [id, folder] of HOME) {
        assert.ok(RECIPES[id], 'no ready-made extension is called ' + id);
        const website = { ...RECIPES[id].website };
        if (!website.sites || website.sites.length === 0) {
            website.sites = ['example.com'];
        }
        list.push([id, site_code(website).replace('// ==/Moss==', '// folder: ' + folder + '\n// ==/Moss==')]);
    }
    await page.evaluate(async function (items) {
        const scripts = {};
        for (const [id, code] of items) {
            scripts[id] = { id, code, enabled: true, options: {}, source: null };
        }
        await chrome.storage.local.set({ scripts, insights_asked: true });
        await chrome.runtime.sendMessage({ type: 'sync.wait' });
    }, list);
}

/*
 * picture_of(file) -> a PNG file as an address for a page
 */
async function picture_of(file) {
    return 'data:image/png;base64,' + (await readFile(file)).toString('base64');
}

/*
 * compose(page, size, inside, file) — draw inside on Moss green, and keep it as file
 */
async function compose(page, size, inside, file) {
    const font = (await readFile(join(ROOT, 'src/fonts/Nunito-Latin.woff2'))).toString('base64');
    await page.setViewportSize(size);
    await page.setContent(`<!doctype html><style>@font-face{font-family:Nunito;src:url(data:font/woff2;base64,${font});font-weight:400 800}
        *{box-sizing:border-box}body{margin:0;width:${size.width}px;height:${size.height}px;overflow:hidden;position:relative;color:#fefefa;font-family:Nunito;
        background:radial-gradient(circle at 85% 0,#1f6f3c,#04432a 62%)}h1{margin:0;font-weight:800;letter-spacing:-.02em}
        .frame{position:absolute;display:flex;overflow:hidden;border-radius:18px 18px 0 0;box-shadow:0 0 0 6px #ffffff2b,0 20px 60px #0007;background:#fff}.frame img{display:block}</style>${inside}`);
    await page.evaluate(async function () {
        await document.fonts.ready;
        for (const image of document.images) {
            await image.decode();
        }
    });
    await page.screenshot({ path: file });
}

/*
 * take_beside(kit) -> larger article text, made beside the website
 */
async function take_beside(kit) {
    const { context, page, home, temp } = kit;
    const site = await context.newPage();
    await site.goto(SITE + '/window-sill');
    const popup = await context.newPage();
    await popup.addInitScript(function () {
        const query = chrome.tabs.query.bind(chrome.tabs);
        chrome.tabs.query = function (wanted) { return query(wanted.active ? { url: 'https://www.garden.example/*' } : wanted); };
    });
    await popup.goto(new URL('../popup/list.html', home).href);
    await popup.locator('#new-here').click();
    await site.bringToFront();
    const panel = await open_panel(page, /index\.html\?new=.*&tab=\d+/);
    await panel.until('document.querySelector("#new-reading") !== null', 'The preset is offered');
    await panel.run('document.querySelector("#new-reading").click()');
    await panel.run('setTimeout(function () { document.querySelector("#new-reading-form button").click(); }, 0)');
    await panel.until('document.querySelector("[data-key$=size]") !== null && document.querySelector("#blocks-work").offsetParent !== null', 'It opens as blocks');
    await panel.run('const size = document.querySelector("[data-key$=size]"); size.value = "26"; size.dispatchEvent(new Event("change"))');
    await panel.until('document.querySelector("#blocks-say") !== null && /article text is changed/.test(document.querySelector("#blocks-say").textContent)', 'The text is larger');
    await site.setViewportSize({ width: 860, height: 796 });
    await site.waitForFunction(function () { return getComputedStyle(document.querySelector('main p')).fontSize === '26px'; });
    await panel.shot('panel');
    await site.screenshot({ path: join(temp, 'site.png') });
}

/*
 * take_screens(kit) -> the choices, a small tool, the export and the home screen
 */
async function take_screens(kit) {
    const { context, page, home, temp } = kit;
    await page.bringToFront();
    await page.goto(home);
    await page.locator('#extensions').waitFor();
    await store_home(page);
    await page.goto(home);
    await page.locator('[data-folder=Play]').waitFor();
    await page.waitForTimeout(700); // the moss at the top settles
    await page.screenshot({ path: join(temp, 'home.png') });

    await page.goto(new URL('../studio/script.html?id=dark_site', home).href);
    await page.locator('#basic-name').waitFor();
    await page.locator('#export').click();
    await page.locator('#export-dialog[open] #ex-features > *').first().waitFor({ state: 'attached' });
    await page.waitForTimeout(700);
    await page.screenshot({ path: join(temp, 'export.png') });

    const tool = await context.newPage();
    await tool.goto(new URL('../studio/index.html?new=', home).href);
    await tool.locator('#new-extension[open]').waitFor();
    await tool.mouse.move(2, 2);
    await tool.waitForTimeout(500);
    await tool.screenshot({ path: join(temp, 'new.png') });
    await tool.locator('[data-go=tool]').click();
    await tool.locator('[data-starter=popup]').click();
    await tool.locator('#icon-field img').waitFor();
    await tool.waitForTimeout(700);
    await tool.evaluate(function () { scrollTo(0, 0); });
    await tool.screenshot({ path: join(temp, 'tool.png') });
}

const folder = resolve(process.argv[2] || '');
if (process.argv.length !== 3) {
    throw new Error('Usage: node tools/store-pictures.mjs <folder>');
}
await mkdir(folder, { recursive: true });
const temp = await mkdtemp(join(tmpdir(), 'moss-store-'));
process.env.MOSS_SHOTS = temp; // where the side panel's picture goes
const kit = { ...await open_moss(join(temp, 'profile'), true), temp };
try {
    kit.context.setDefaultTimeout(12000);
    await kit.context.route(/^https?:/, async function (route) {
        await route.fulfill({ contentType: 'text/html', body: ARTICLE });
    });
    await kit.page.goto(kit.home);
    await kit.page.evaluate(async function () { await chrome.storage.local.set({ insights_asked: true }); });
    await take_beside(kit);
    await take_screens(kit);
    const page = await kit.context.newPage();
    const beside = '<img height="796" src="' + await picture_of(join(temp, 'site.png')) + '"><img height="796" style="border-left:1px solid #cdd5c8" src="' + await picture_of(join(temp, 'panel.png')) + '">';
    await compose(page, { width: 1280, height: 800 }, '<h1 style="padding:34px 0 0;text-align:center;font-size:46px">Change a website, right beside it</h1>' +
        '<div class="frame" style="left:30px;top:122px;width:1220px">' + beside + '</div>', join(folder, '1-beside.png'));
    const rest = [['new', '2-make', 'Start with what you want'], ['tool', '3-tool', 'Build a small tool without code'],
        ['export', '4-export', 'Take it with you as its own extension'], ['home', '5-home', 'All your extensions in one place']];
    for (const [name, file, title] of rest) {
        await compose(page, { width: 1280, height: 800 }, '<h1 style="padding:34px 0 0;text-align:center;font-size:46px">' + title + '</h1>' +
            '<div class="frame" style="left:96px;top:122px;width:1088px"><img width="1088" src="' + await picture_of(join(temp, name + '.png')) + '"></div>', join(folder, file + '.png'));
    }
    const logo = 'data:image/svg+xml;base64,' + (await readFile(join(ROOT, 'icons/moss.svg'))).toString('base64');
    await compose(page, { width: 1400, height: 560 }, '<img style="position:absolute;left:90px;top:112px" width="92" src="' + logo + '">' +
        '<h1 style="position:absolute;left:90px;top:226px;font-size:80px;line-height:1.02">Make the web<br>yours.</h1>' +
        '<div class="frame" style="left:700px;top:70px;width:1220px;transform:scale(.72);transform-origin:0 0">' + beside + '</div>', join(folder, 'marquee-1400x560.png'));
    assert.deepEqual(kit.problems, []);
} finally {
    await kit.context.close();
    await rm(temp, { recursive: true, force: true, maxRetries: 5 });
}
console.log('The pictures are in ' + folder);
