'use strict';
/*
 * Tests for the news feed and for switching Moss to a new version.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { read } from './helpers.js';
import { check_moss_update, load_update, restart_now, restart_when_quiet, update_done, update_waiting } from '../src/lib/moss_update.js';
import { load_news, mark_news_read, newest_version, read_news, refresh_news, start_news } from '../src/lib/news.js';

const NOW = Date.parse('2027-01-10T12:00:00Z');
const BUNDLED = { news: [{ id: 'old', date: '2026-12-01', title: 'Hello' }] };

/*
 * fake_browser(pages, install_type) -> chrome with storage, open pages, and a count of restarts
 */
function fake_browser(pages, install_type) {
    const data = {};
    const made = { data, restarts: 0 };
    globalThis.chrome = {
        storage: { local: {
            get: async function (key) { return key in data ? { [key]: structuredClone(data[key]) } : {}; },
            set: async function (patch) { Object.assign(data, structuredClone(patch)); },
        } },
        runtime: {
            getURL: function (path) { return 'data:application/json,' + encodeURIComponent(JSON.stringify(path === 'news.json' ? BUNDLED : {})); },
            getManifest: function () { return { version: '0.2.0' }; },
            getContexts: async function () { return pages; },
            requestUpdateCheck: async function () { return { status: 'update_available', version: '0.3.0' }; },
            reload: function () { made.restarts++; },
        },
        management: { getSelf: async function () { return { installType: install_type || 'normal' }; } },
    };
    return made;
}

/*
 * feed(news) -> a fetch that answers with this news
 */
function feed(news) {
    return async function () { return { ok: true, text: async function () { return JSON.stringify({ news }); } }; };
}

test('the news that ships with Moss is well formed', function () {
    const data = JSON.parse(read('news.json'));
    assert.equal(read_news(data).length, data.news.length);
});

test('news keeps only well formed items and safe links', function () {
    const items = read_news({ news: [
        { id: 'a', date: '2027-01-01', title: 'A', text: '<img onerror=x>', link: 'javascript:alert(1)', version: '0.3.0' },
        { id: 'a', date: '2027-01-02', title: 'Same id' },
        { id: 'b', date: '2027-01-03', title: 'B', link: 'https://example.org/', version: 'x', notify: 'yes' },
        { id: 'c', date: 'soon', title: 'C' }, { id: 'd', date: '2027-01-01' }, null, 4,
    ] });
    assert.deepEqual(items, [
        { id: 'b', date: '2027-01-03', title: 'B', text: '', link: 'https://example.org/' },
        { id: 'a', date: '2027-01-01', title: 'A', text: '<img onerror=x>', version: '0.3.0' },
    ]);
    assert.equal(newest_version(items), '0.3.0');
    assert.deepEqual(read_news(null), []);
});

test('a new person has nothing unread; later news is unread, told once, then read', async function () {
    fake_browser([]);
    await start_news('install');
    assert.deepEqual((await load_news()).unread, []);
    const news = [
        { id: 'big', date: '2027-01-09', title: 'Big', notify: true },
        { id: 'small', date: '2027-01-08', title: 'Small' },
        { id: 'stale', date: '2026-12-02', title: 'Long ago', notify: true },
    ];
    const told = await refresh_news({ force: false, now: NOW, fetch_impl: feed(news) });
    assert.equal(told.length, 1);
    assert.equal(told[0].id, 'big');
    assert.deepEqual((await load_news()).unread, ['big', 'small', 'stale']);
    assert.deepEqual(await refresh_news({ force: true, now: NOW, fetch_impl: feed(news) }), [], 'not told twice');
    await mark_news_read();
    assert.deepEqual((await load_news()).unread, []);
});

test('the feed is read twice a day, and a broken one changes nothing', async function () {
    fake_browser([]);
    let asked = 0;
    const broken = async function () { asked++; throw new Error('offline'); };
    await refresh_news({ now: NOW, fetch_impl: feed([{ id: 'x', date: '2027-01-09', title: 'X' }]) });
    await refresh_news({ now: NOW + 3600e3, fetch_impl: broken });
    assert.equal(asked, 0);
    await refresh_news({ now: NOW + 13 * 3600e3, fetch_impl: broken });
    assert.equal(asked, 1);
    assert.equal((await load_news()).items.length, 2, 'the kept item and the bundled one');
});

test('someone who updates from a Moss without news sees it as new', async function () {
    fake_browser([]);
    await start_news('update');
    assert.deepEqual((await load_news()).unread, ['old']);
});

test('a waiting version starts by itself only when nobody is using Moss', async function () {
    const pages = [];
    const browser = fake_browser(pages);
    assert.equal(await restart_when_quiet(false), false, 'nothing is waiting');
    await update_waiting('0.3.0');
    assert.equal(await restart_when_quiet(true), false, 'extensions are talking to Moss');
    pages.push({ documentUrl: 'chrome-extension://x/src/dashboard/index.html' });
    assert.equal(await restart_when_quiet(false), false, 'a page is open');
    pages.pop();
    assert.equal(await restart_when_quiet(false), true);
    assert.equal(browser.restarts, 1);
});

test('pressing Restart never closes work in Studio, and Moss opens again afterwards', async function () {
    const pages = [{ documentUrl: 'chrome-extension://x/src/studio/index.html' }];
    const browser = fake_browser(pages);
    await update_waiting('0.3.0');
    assert.equal(await restart_now(), 'studio');
    assert.equal(browser.restarts, 0);
    pages.pop();
    assert.equal(await restart_now(), 'restarting');
    assert.equal(browser.restarts, 1);
    chrome.runtime.getManifest = function () { return { version: '0.3.0' }; };
    assert.equal((await load_update()).ready, '');
    assert.equal(await update_done('0.2.0'), true);
    assert.equal((await load_update()).from, '0.2.0');
    assert.equal(await update_done('0.2.0'), false, 'only once');
});

test('Check for updates tells a copy from the store and one from a folder apart', async function () {
    const items = [{ id: 'n', date: '2027-01-01', title: 'N', version: '0.4.0' }];
    fake_browser([]);
    assert.deepEqual(await check_moss_update(items), { status: 'coming', version: '0.3.0' });
    fake_browser([], 'development');
    assert.deepEqual(await check_moss_update(items), { status: 'folder', version: '0.4.0' });
    assert.deepEqual(await check_moss_update([]), { status: 'current', version: '0.2.0' });
});
