'use strict';
/*
 * The layout of an open website for the AI: names of its parts and main colours, never its
 * words. It is read only when the user ticks the box, and only from a tab of that website.
 */

import { parse_meta, url_matches } from '../lib/meta.js';

/*
 * outline_page() -> indented lines such as "div#header.top". Runs inside the website, so it
 * may not use anything outside itself.
 */
function outline_page() {
    const lines = [];
    const NAME = /^[A-Za-z_][\w-]{0,40}$/;
    const SKIPPED = ['SCRIPT', 'STYLE', 'LINK', 'META', 'NOSCRIPT', 'PATH', 'BR', 'TEMPLATE'];

    /*
     * describe(element) -> its tag, id and first classes
     */
    function describe(element) {
        let text = element.tagName.toLowerCase();
        if (NAME.test(element.id)) {
            text += '#' + element.id;
        }
        for (const name of [...element.classList].slice(0, 3)) {
            if (NAME.test(name)) {
                text += '.' + name;
            }
        }
        return text;
    }

    /*
     * walk(element, depth) — list an element once, however often it repeats beside itself
     */
    function walk(element, depth) {
        const seen = new Set();
        for (const child of element.children) {
            if (lines.length >= 220 || depth > 9) {
                return;
            }
            const text = describe(child);
            if (SKIPPED.includes(child.tagName.toUpperCase()) || seen.has(text)) {
                continue;
            }
            seen.add(text);
            lines.push(' '.repeat(depth) + text);
            walk(child, depth + 1);
        }
    }

    const look = getComputedStyle(document.body);
    lines.push('page background ' + look.backgroundColor + ', text ' + look.color);
    walk(document.body, 0);
    return lines.join('\n').slice(0, 9000);
}

/*
 * matching_tab(code) -> the newest open tab where this extension runs, or null
 */
export async function matching_tab(code) {
    const meta = parse_meta(code).meta;
    const tabs = await chrome.tabs.query({ url: ['https://*/*', 'http://*/*'] });
    tabs.sort(function (a, b) { return (b.lastAccessed || 0) - (a.lastAccessed || 0); });
    for (const tab of tabs) {
        if (url_matches(meta, tab.url)) {
            return tab;
        }
    }
    return null;
}

/*
 * tab_site(tab_id) -> { id, host } of the website in that tab, or null when it shows none
 */
export async function tab_site(tab_id) {
    const tab = await chrome.tabs.get(tab_id);
    return /^https?:/.test(tab.url || '') ? { id: tab.id, host: new URL(tab.url).hostname.replace(/^www\./, '') } : null;
}

/*
 * site_tab(text) -> { id, host } of the newest open tab whose website is named in the text, or null
 */
export async function site_tab(text) {
    const words = text.toLowerCase();
    const tabs = await chrome.tabs.query({ url: ['https://*/*', 'http://*/*'] });
    tabs.sort(function (a, b) { return (b.lastAccessed || 0) - (a.lastAccessed || 0); });
    for (const tab of tabs) {
        const host = new URL(tab.url).hostname.replace(/^www\./, '');
        const name = host.split('.').slice(-2)[0]; // "youtube" for people who leave out ".com"
        if (words.includes(host) || (name.length > 3 && words.includes(name))) {
            return { id: tab.id, host };
        }
    }
    return null;
}

/*
 * read_layout(tab_id) -> the outline of that tab
 */
export async function read_layout(tab_id) {
    const [result] = await chrome.scripting.executeScript({ target: { tabId: tab_id }, func: outline_page });
    return result.result;
}
