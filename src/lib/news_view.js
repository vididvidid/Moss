'use strict';
/*
 * What a press on the Moss mark in the dashboard shows: the news. Styles are in src/news.css.
 */
import { el } from './app_library.js';
import { load_news, mark_news_read, NEWS_KEY } from './news.js';

/*
 * day_of(date) -> 'YYYY-MM-DD' as the person writes dates
 */
function day_of(date) {
    return new Date(date + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
}

/*
 * news_item(item, is_new) -> one piece of news
 */
function news_item(item, is_new) {
    const row = el('li', 'news-item' + (is_new ? ' is-new' : ''));
    row.append(el('p', 'news-date', day_of(item.date) + (item.version ? ' · Moss ' + item.version : '')), el('h3', '', item.title));
    if (item.text) {
        row.append(el('p', '', item.text));
    }
    if (item.link) {
        const link = el('a', '', 'Read more');
        link.href = item.link;
        link.target = '_blank';
        link.rel = 'noreferrer';
        row.append(link);
    }
    return row;
}

/*
 * news_panel() -> Promise of the list of news; showing it counts as having read it
 */
export async function news_panel() {
    const { items, unread } = await load_news();
    const list = el('ul', 'news-list');
    for (const item of items) {
        list.append(news_item(item, unread.includes(item.id)));
    }
    await mark_news_read();
    return el('div', 'news', el('h2', '', 'What\'s new'), el('p', 'news-date', 'You have Moss ' + chrome.runtime.getManifest().version), list);
}

/*
 * watch_news(button) — a dot on the Moss mark while there is unread news
 */
export async function watch_news(button) {
    const label = button.getAttribute('aria-label');

    /*
     * draw() — show or hide the dot
     */
    async function draw() {
        const waiting = (await load_news()).unread.length > 0;
        button.classList.toggle('has-news', waiting);
        button.setAttribute('aria-label', label + (waiting ? ', something new' : ''));
    }
    chrome.storage.onChanged.addListener(function (changes, area) {
        if (area === 'local' && changes[NEWS_KEY]) {
            void draw();
        }
    });
    await draw();
}
