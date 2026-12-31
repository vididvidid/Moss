'use strict';
/*
 * News about Moss. The maker edits news.json in the repository; Moss reads it now and then.
 * It is only ever shown as plain text: nothing in it can run, and nothing about the person
 * is sent. The copy inside the extension is used when there is no connection.
 *
 * news.json: { "news": [struct news_item] }
 * struct news_item {
 *     id: string;          never change it: it remembers what was read
 *     date: 'YYYY-MM-DD';
 *     title, text: string;
 *     version: string;     the Moss version it is about (optional)
 *     link: string;        an https address (optional)
 *     notify: boolean;     also show a notification (optional)
 * }
 * Stored as moss_news: { checked_at, items: struct news_item[], seen: id[], told: id[] }
 */
import { compare_versions } from './updater.js';

export const NEWS_URL = 'https://raw.githubusercontent.com/vididvidid/Moss/main/news.json';
export const NEWS_KEY = 'moss_news';
const EVERY = 12 * 3600e3;
const MAX_ITEMS = 20;
const MAX_BYTES = 64 * 1024;
const DAY = 24 * 3600e3;

/*
 * short_text(value, max) -> value as one trimmed text, '' when it is not text
 */
function short_text(value, max) {
    return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

/*
 * read_news(data) -> struct news_item[] holding only what is well formed, newest first
 */
export function read_news(data) {
    const out = [];
    const ids = new Set();
    for (const raw of data && Array.isArray(data.news) ? data.news : []) {
        if (raw === null || typeof raw !== 'object') {
            continue;
        }
        const item = { id: short_text(raw.id, 80), date: short_text(raw.date, 10), title: short_text(raw.title, 120), text: short_text(raw.text, 1000) };
        if (!item.id || !item.title || ids.has(item.id) || !/^\d{4}-\d{2}-\d{2}$/.test(item.date) || Number.isNaN(Date.parse(item.date))) {
            continue;
        }
        if (/^\d+(\.\d+){1,3}$/.test(raw.version)) {
            item.version = raw.version;
        }
        if (typeof raw.link === 'string' && raw.link.length < 500 && URL.canParse(raw.link) && new URL(raw.link).protocol === 'https:') {
            item.link = raw.link;
        }
        if (raw.notify === true) {
            item.notify = true;
        }
        ids.add(item.id);
        out.push(item);
    }
    out.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
    return out.slice(0, MAX_ITEMS);
}

/*
 * newest_version(items) -> the highest Moss version the news speaks of, or ''
 */
export function newest_version(items) {
    let best = '';
    for (const item of items) {
        if (item.version && (best === '' || compare_versions(item.version, best) > 0)) {
            best = item.version;
        }
    }
    return best;
}

/*
 * stored_news() -> what is kept in storage, always with every field
 */
async function stored_news() {
    const got = await chrome.storage.local.get(NEWS_KEY);
    return Object.assign({ checked_at: 0, items: [], seen: null, told: [] }, got[NEWS_KEY]);
}

/*
 * bundled_news() -> the news that came with this version of Moss
 */
async function bundled_news() {
    const reply = await fetch(chrome.runtime.getURL('news.json'));
    return read_news(await reply.json());
}

/*
 * load_news() -> { items, unread: id[], checked_at }. A new person starts with nothing unread.
 */
export async function load_news() {
    const kept = await stored_news();
    const items = read_news({ news: kept.items.concat(await bundled_news()) });
    const unread = [];
    for (const item of items) {
        if (kept.seen !== null && !kept.seen.includes(item.id)) {
            unread.push(item.id);
        }
    }
    return { items, unread, checked_at: kept.checked_at };
}

/*
 * mark_news_read() — everything there is now counts as read
 */
export async function mark_news_read() {
    const { items } = await load_news();
    const kept = await stored_news();
    kept.seen = [];
    for (const item of items) {
        kept.seen.push(item.id);
    }
    await chrome.storage.local.set({ [NEWS_KEY]: kept });
}

/*
 * start_news(reason) — after an install all of it is old news; after an update from a Moss
 * without news, all of it is new
 */
export async function start_news(reason) {
    if (reason === 'install') {
        await mark_news_read();
        return;
    }
    const kept = await stored_news();
    if (kept.seen === null) {
        kept.seen = [];
        await chrome.storage.local.set({ [NEWS_KEY]: kept });
    }
}

/*
 * refresh_news({ force, now, fetch_impl }) -> items to notify about: unread, marked by the
 * maker, at most two weeks old and not told before. Reads the feed at most every 12 hours
 * unless forced; a feed that cannot be read changes nothing.
 */
export async function refresh_news(opts) {
    const now = opts.now || Date.now();
    const before = await stored_news();
    if (!opts.force && now - before.checked_at < EVERY) {
        return [];
    }
    const items = [];
    try {
        const reply = await (opts.fetch_impl || fetch)(NEWS_URL, { cache: 'no-cache', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(10e3) });
        const text = reply.ok ? await reply.text() : '';
        if (text === '' || text.length > MAX_BYTES) {
            throw new Error('No news file');
        }
        items.push(...read_news(JSON.parse(text)));
    } catch (e) {
        // Offline or not published yet: try again next time, keep what is known.
        const kept = await stored_news();
        kept.checked_at = now;
        await chrome.storage.local.set({ [NEWS_KEY]: kept });
        return [];
    }
    const kept = await stored_news();
    kept.items = items;
    kept.checked_at = now;
    const tell = [];
    for (const item of items) {
        const fresh = now - Date.parse(item.date) < 14 * DAY;
        if (item.notify && fresh && kept.seen !== null && !kept.seen.includes(item.id) && !kept.told.includes(item.id)) {
            tell.push(item);
            kept.told.push(item.id);
        }
    }
    kept.told = kept.told.slice(-MAX_ITEMS);
    await chrome.storage.local.set({ [NEWS_KEY]: kept });
    return tell;
}
