'use strict';
/*
 * The website in a real browser, and the file it gives people. The demo is compared, reset and used
 * with the keyboard alone at several widths. Then the actual zip is unpacked and loaded, and opened
 * on six addresses and on pages with and without an article. All addresses are made up and answered
 * here; nothing is fetched from the web.
 *
 * MOSS_PLAYWRIGHT, MOSS_CHROMIUM  as in demo-kit.mjs
 * MOSS_ONLY=demo,widths,phone,scope,article   only those parts
 * MOSS_SHOTS                      optional folder for pictures
 * --before                        with scope: load what the website made until 0.2.4 instead
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { ARTICLE, OTHERS, page_with } from '../tests/fixtures/articles.mjs';
import { ADDRESSES, OLD_MATCH, TYPED } from '../tests/fixtures/scope.mjs';
import { read_zip } from './read_zip.mjs';

const ROOT = join(import.meta.dirname, '..');
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.MOSS_PLAYWRIGHT || 'playwright');
const HOME = 'https://moss.test/Moss/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const BEFORE = process.argv.includes('--before');

const temp = await mkdtemp(join(tmpdir(), 'moss-site-smoke-'));
const built = join(temp, 'site');
execFileSync(process.execPath, [join(ROOT, 'tools/site.mjs'), built]);

/*
 * open(name, extension, options) -> a browser of its own, with that unpacked extension or none
 */
async function open(name, extension = '', options = {}) {
    const context = await chromium.launchPersistentContext(join(temp, name), {
        executablePath: process.env.MOSS_CHROMIUM, channel: process.env.MOSS_CHROMIUM ? undefined : 'chromium', headless: false,
        args: extension === '' ? [] : ['--load-extension=' + extension, '--disable-extensions-except=' + extension],
        acceptDownloads: true, viewport: { width: 1366, height: 800 }, ...options,
    });
    context.setDefaultTimeout(8000);
    return context;
}

/*
 * open_demo(name, options) -> { context, page, heard, asked } with the built website showing.
 * heard: local outcomes; asked: every address that the page wanted
 */
async function open_demo(name, options) {
    const context = await open(name, '', options);
    const asked = [];
    await context.route(/^https?:/, async function (route) {
        const url = new URL(route.request().url());
        asked.push(url.href);
        if (url.href.startsWith(HOME)) {
            const path = url.pathname.slice('/Moss/'.length) || 'index.html';
            await route.fulfill({ contentType: TYPES[extname(path)] || 'application/octet-stream', body: await readFile(join(built, path)) });
        } else {
            await route.abort();
        }
    });
    await context.addInitScript(function () {
        window.heard = [];
        document.addEventListener('moss-outcome', function (event) { window.heard.push(event.detail); });
    });
    const page = await context.newPage();
    const problems = [];
    page.on('pageerror', function (error) { problems.push(error.message); });
    await page.goto(HOME);
    await page.locator('#changes button').first().waitFor();
    await page.frameLocator('#page').locator('article').waitFor();
    return { context, page, asked, problems, heard: function () { return page.evaluate(function () { return window.heard; }); } };
}

/*
 * look_of(page) -> what matters about how the sample newspaper looks
 */
function look_of(page) {
    return page.evaluate(function () {
        const inside = document.querySelector('#page').contentDocument;
        const out = { wide: inside.documentElement.scrollWidth > inside.documentElement.clientWidth };
        for (const [name, selector] of [['text', 'article p'], ['title', 'h1'], ['header', 'header b'], ['body', 'body']]) {
            out[name] = getComputedStyle(inside.querySelector(selector)).fontSize;
        }
        out.zoom = getComputedStyle(inside.body).zoom;
        out.article = Math.round(inside.querySelector('article').getBoundingClientRect().width);
        out.picture = inside.querySelector('img').getBoundingClientRect().width > 0;
        return out;
    });
}

/*
 * take(page, site, file) -> the zip that the demo gives for that website, kept as a file
 */
async function take(page, site, file) {
    await page.locator('#where').fill(site);
    await page.locator('#export button').click();
    await page.locator('#review[open]').waitFor();
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#make').click()]);
    await download.saveAs(file);
    return download.suggestedFilename();
}

/*
 * unpack(file, folder) — the files of a zip as a folder that Chrome can load
 */
async function unpack(file, folder) {
    await mkdir(folder, { recursive: true });
    for (const [name, content] of read_zip(await readFile(file))) {
        assert.ok(/^[\w.-]+$/.test(name), 'a plain file name: ' + name);
        await writeFile(join(folder, name), content);
    }
}

/*
 * check_demo() — compare, keep, review, cancel and create
 */
async function check_demo() {
    const { context, page, asked, problems, heard } = await open_demo('demo');
    try {
        const original = await look_of(page);
        assert.equal(await page.locator('#export button').isDisabled(), true, 'nothing to keep yet');
        for (const size of ['18', '22', '26']) {
            await page.locator('#sizes input[value="' + size + '"]').check();
            const now = await look_of(page);
            assert.equal(now.text, size + 'px');
            assert.deepEqual([now.title, now.header, now.body, now.zoom, now.wide], [original.title, original.header, original.body, original.zoom, false], 'only the paragraphs change');
        }
        await page.locator('#view [data-view=original]').click();
        assert.deepEqual(await look_of(page), original);
        assert.match(await page.locator('#told').textContent(), /original page\. Your choices are kept/);
        assert.equal(await page.locator('#export button').isDisabled(), true, 'the original cannot be taken home');
        await page.locator('#view [data-view=changed]').click();
        assert.equal((await look_of(page)).text, '26px', 'the choice is still there');

        // Banners away: the article gets the room, and gives it back.
        await page.locator('[data-change=ads]').click();
        const roomy = await look_of(page);
        assert.ok(roomy.article > original.article + 100 && roomy.picture, 'the empty side is used');
        await page.locator('#reset').click();
        assert.deepEqual(await look_of(page), original, 'Reset brings everything back');
        assert.equal(await page.evaluate(function () { return document.activeElement.dataset.change; }), 'dark', 'the keyboard is not lost');

        // Only a clear secure website gets as far as a review, and a cancelled review makes nothing.
        let downloads = 0;
        page.on('download', function () { downloads++; });
        await page.locator('#sizes input[value="22"]').check();
        assert.equal(await page.locator('#where').inputValue(), '', 'no website is suggested as if it were chosen');
        for (const wrong of ['', 'http://www.reader.test', 'www.reader.test/news', 'www.reader.test:8443', 'me@reader.test']) {
            await page.locator('#where').fill(wrong);
            await page.locator('#export button').click();
            assert.equal(await page.locator('#review[open]').count(), 0, wrong);
            assert.equal(await page.evaluate(function () { return document.activeElement.id; }), 'where');
        }
        await page.locator('#where').fill(TYPED);
        await page.locator('#export button').click();
        assert.deepEqual(await page.locator('#review-where li').allTextContents(), ['https://www.reader.test/*']);
        await shot(page, 'review');
        await page.keyboard.press('Escape');
        assert.equal(await page.evaluate(function () { return document.activeElement.textContent.trim(); }), 'Review where it runs', 'back to where it was');
        assert.equal(await page.locator('#told').textContent(), 'Nothing was made.');

        // A choice that changes behind an open review takes the approval away.
        await page.locator('#export button').click();
        await page.evaluate(function () { document.querySelector('[data-change=dark]').click(); });
        await page.locator('#make').click();
        assert.match(await page.locator('#review-problem').textContent(), /choices changed/);
        await page.locator('#review-cancel').click();
        assert.equal(downloads, 0, 'no file so far');

        // A failure says so and can be tried again.
        await page.locator('#export button').click();
        await page.evaluate(function () {
            window.real_url = URL.createObjectURL;
            URL.createObjectURL = function () { throw new Error('full'); };
        });
        await page.locator('#make').click();
        await page.locator('#review-problem', { hasText: 'could not be made' }).waitFor();
        await page.evaluate(function () { URL.createObjectURL = window.real_url; });
        await page.locator('#review-cancel').click();

        const first = join(temp, 'first.zip');
        assert.equal(await take(page, TYPED, first), 'www-reader-test-extension.zip');
        assert.match(await page.locator('#told').textContent(), /Project files created.*Chrome has not installed them/);
        assert.equal(await take(page, TYPED, join(temp, 'second.zip')), 'www-reader-test-extension-2.zip');
        const files = new Map(read_zip(await readFile(first)));
        assert.deepEqual(JSON.parse(files.get('manifest.json')).content_scripts[0].matches, ['https://www.reader.test/*']);

        const counts = {};
        for (const name of await heard()) {
            counts[name] = (counts[name] || 0) + 1;
        }
        assert.deepEqual([counts.choice_invalid, counts.files_created, counts.files_failed], [5, 2, 1], JSON.stringify(counts));
        for (const address of asked) {
            assert.ok(address.startsWith(HOME), 'nothing else is asked: ' + address);
            assert.ok(!address.includes('reader.test'), 'the typed website stays here');
        }
        assert.deepEqual(problems, []);
    } finally {
        await context.close();
    }
    console.log('ok   The demo compares, resets, and shows the exact access before any file');
}

/*
 * shot(page, name) — a picture when MOSS_SHOTS is set
 */
async function shot(page, name) {
    if (process.env.MOSS_SHOTS) {
        await page.screenshot({ path: join(process.env.MOSS_SHOTS, name + '.png') });
    }
}

/*
 * check_widths() — no sideways scrolling, the promise and the first action in view, keyboard alone
 */
async function check_widths() {
    const { context, page, problems } = await open_demo('widths', { reducedMotion: 'reduce' });
    try {
        for (const [width, height] of [[320, 700], [390, 844], [768, 1024], [1024, 768], [1366, 768], [1920, 1080]]) {
            await page.setViewportSize({ width, height });
            await page.reload();
            await page.locator('#sizes input').first().waitFor();
            const fits = await page.evaluate(function () {
                return [document.documentElement.scrollWidth <= innerWidth, document.querySelector('h1').getBoundingClientRect().bottom < innerHeight, document.querySelector('.try').getBoundingClientRect().top < innerHeight];
            });
            assert.deepEqual(fits, [true, true, true], 'at ' + width);
            await page.locator('#sizes input[value="26"]').check();
            const text_shows = await page.evaluate(function () {
                const frame = document.querySelector('#page');
                const top = frame.contentDocument.querySelector('article p').getBoundingClientRect().top;
                return top >= 0 && top + 30 < frame.clientHeight;
            });
            assert.ok(text_shows, 'the larger text is in view at ' + width);
            await page.locator('[data-change=ads]').click();
            assert.equal((await look_of(page)).wide, false, 'the sample fits at ' + width);
            await shot(page, 'site-' + width);
            await page.locator('#where').fill(TYPED);
            await page.locator('#export button').click();
            const box = await page.locator('#review').boundingBox();
            assert.ok(box.x >= 0 && box.x + box.width <= width && box.y >= 0 && box.height <= height, 'the review fits at ' + width);
            await page.keyboard.press('Escape');
        }
        const moving = await page.evaluate(function () {
            let count = 0;
            for (const move of document.getAnimations()) {
                count += move.playState === 'running' ? 1 : 0;
            }
            return count;
        });
        assert.equal(moving, 0, 'nothing moves for people who asked for that');

        // Keyboard alone: size, compare, reset.
        await page.reload();
        await page.locator('#sizes input').first().focus();
        await page.keyboard.press('ArrowRight');
        assert.equal((await look_of(page)).text, '18px');
        for (const name of ['original', 'changed']) {
            await page.locator('#view [data-view=' + name + ']').focus();
            await page.keyboard.press('Enter');
            assert.equal(await page.locator('#view [data-view=' + name + ']').getAttribute('aria-pressed'), 'true');
        }
        const shown = await page.locator('#view [data-view=changed]').evaluate(function (button) { return getComputedStyle(button).outlineStyle; });
        assert.equal(shown, 'solid', 'the keyboard can be followed');
        assert.deepEqual(problems, []);
    } finally {
        await context.close();
    }
    console.log('ok   It fits from 320 to 1920 pixels, without motion and with the keyboard alone');
}

/*
 * check_phone() — share, cancel, copy and a plain link, without promising an install
 */
async function check_phone() {
    const { context, page, heard } = await open_demo('phone', {
        viewport: { width: 390, height: 844 }, userAgent: 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Mobile Safari/537.36',
    });
    try {
        const own = page.locator('.panel .on-phone');
        await own.waitFor();
        assert.match(await own.textContent(), /need Chrome on a computer/);
        for (const [mode, words] of [['done', /Done/], ['cancel', /Nothing was sent/], ['none', /Link copied/], ['fail', /Open this address/]]) {
            await page.evaluate(function (wanted) {
                const error = { cancel: 'AbortError', fail: 'NotAllowedError' }[wanted];
                const share = wanted === 'none' ? undefined : async function () {
                    if (error) {
                        throw new DOMException('x', error);
                    }
                };
                Object.defineProperty(navigator, 'share', { configurable: true, value: share });
                Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async function (text) { window.copied = text; } } });
            }, mode);
            await own.locator('.send').click();
            await own.locator('.sent', { hasText: words }).waitFor();
        }
        assert.equal(await own.locator('.sent a').getAttribute('href'), HOME, 'a plain link is left');
        assert.equal(await page.evaluate(function () { return window.copied; }), HOME);
        assert.deepEqual(await heard(), ['link_shared', 'share_canceled', 'link_copied', 'share_failed']);
    } finally {
        await context.close();
    }
    console.log('ok   A phone gets a next step that works');
}

/*
 * answer(context, pages) — pages: { [path]: body of <main> } for every made-up website
 */
async function answer(context, pages) {
    await context.route(/^https?:/, async function (route) {
        const path = new URL(route.request().url()).pathname;
        await route.fulfill({ contentType: 'text/html', body: page_with(pages[path] || ARTICLE) });
    });
}

/*
 * make_zip(name, size, dark) -> the folder of an unpacked zip that the demo really gave
 */
async function make_zip(name, size, dark) {
    const { context, page } = await open_demo(name + '-demo');
    try {
        if (size !== 0) {
            await page.locator('#sizes input[value="' + size + '"]').check();
        }
        if (dark) {
            await page.locator('[data-change=dark]').click();
        }
        await take(page, TYPED, join(temp, name + '.zip'));
    } finally {
        await context.close();
    }
    const folder = join(temp, name);
    await unpack(join(temp, name + '.zip'), folder);
    return folder;
}

/*
 * check_scope() — the file changes the typed secure website and no other, when opened and reloaded
 */
async function check_scope() {
    const folder = await make_zip('scope', 0, true);
    if (BEFORE) {
        const path = join(folder, 'manifest.json');
        const manifest = JSON.parse(await readFile(path, 'utf8'));
        manifest.content_scripts[0].matches = [OLD_MATCH];
        await writeFile(path, JSON.stringify(manifest));
    }
    const context = await open('scope-profile', folder);
    try {
        await answer(context, {});
        const plain = 'none';
        for (const address of ADDRESSES) {
            const page = await context.newPage();
            await page.goto(address.url);
            for (const visit of ['opened', 'reloaded']) {
                const now = await page.evaluate(function () { return getComputedStyle(document.documentElement).filter; });
                assert.equal(now !== plain, BEFORE ? address.before : address.wanted, address.url + ' ' + visit + ': ' + now);
                await page.reload();
            }
            await page.close();
        }
    } finally {
        await context.close();
    }
    console.log(BEFORE ? 'seen The old file changed five of six addresses, opened and reloaded' : 'ok   The file changes the one website that was reviewed');
}

/*
 * state_of(page) -> sizes and values that tell whether only the article text changed
 */
function state_of(page) {
    return page.evaluate(function () {
        const text = [];
        for (const part of document.querySelectorAll('main p')) {
            text.push(getComputedStyle(part).fontSize);
        }
        const fields = [];
        for (const field of document.querySelectorAll('input')) {
            fields.push(field.value + getComputedStyle(field).fontSize);
        }
        return {
            text: [...new Set(text)].join(), header: getComputedStyle(document.querySelector('#top')).fontSize, title: getComputedStyle(document.querySelector('h1')).fontSize,
            fields: fields.join(), wide: document.documentElement.scrollWidth > innerWidth,
        };
    });
}

/*
 * check_article() — the text changes on an article, on first load, after a reload and when the
 * website swaps its content without loading; every other layout stays as it is
 */
async function check_article() {
    const folder = await make_zip('article', 22, false);
    const pages = { '/lesson': ARTICLE };
    for (const [name, body] of Object.entries(OTHERS)) {
        pages['/' + name] = body;
    }
    const context = await open('article-profile', folder);
    const without = await open('article-plain');
    try {
        for (const each of [context, without]) {
            await answer(each, pages);
        }
        const page = await context.newPage();
        const plain = await without.newPage();
        for (const width of [1366, 390, 320]) {
            await page.setViewportSize({ width, height: 800 });
            await plain.setViewportSize({ width, height: 800 });
            for (const path of Object.keys(pages)) {
                await plain.goto('https://www.reader.test' + path);
                const wanted = await state_of(plain);
                if (path === '/lesson') {
                    wanted.text = '22px';
                }
                await page.goto('https://www.reader.test' + path);
                assert.deepEqual(await state_of(page), wanted, path + ' at ' + width);
                await page.reload();
                assert.deepEqual(await state_of(page), wanted, path + ' at ' + width + ', reloaded');
            }
        }
        // The website changes its content without loading, there and back.
        await page.goto('https://www.reader.test/lesson');
        for (const path of ['/account', '/lesson', '/notice', '/lesson']) {
            await page.evaluate(function ([address, body]) {
                history.pushState(null, '', address);
                document.querySelector('main').innerHTML = body;
            }, [path, pages[path]]);
            await page.waitForTimeout(50);
            assert.equal((await state_of(page)).text, path === '/lesson' ? '22px' : '16px', path + ' without loading');
        }
        // A form that is added to the article later takes the change away.
        await page.evaluate(function () { document.querySelector('article').append(document.createElement('form')); });
        await page.waitForTimeout(50);
        assert.equal((await state_of(page)).text, '16px');
        await page.goto('https://reader.test/lesson');
        assert.equal((await state_of(page)).text, '16px', 'not under another name');
    } finally {
        await context.close();
        await without.close();
    }
    console.log('ok   Only the text of a plain article changes, and a look-alike is left alone');
}

const PARTS = { demo: check_demo, widths: check_widths, phone: check_phone, scope: check_scope, article: check_article };
const only = process.env.MOSS_ONLY ? process.env.MOSS_ONLY.split(',') : Object.keys(PARTS);
try {
    for (const name of only) {
        assert.ok(Object.hasOwn(PARTS, name), 'Unknown part in MOSS_ONLY: ' + name);
        await PARTS[name]();
    }
} finally {
    await rm(temp, { recursive: true, force: true, maxRetries: 5 });
}
