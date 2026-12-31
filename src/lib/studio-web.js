'use strict';

export const MAX_WEB_ORIGINS = 8;

/*
 * parse_web_origins(value) -> the distinct origins an extension may fetch from
 */
export function parse_web_origins(value) {
    const out = [];
    for (const item of (typeof value === 'string' ? value : '').split(/[\n,]+/)) {
        if (!item.trim()) {
            continue;
        }
        let site;
        try {
            site = new URL(item.trim());
        } catch (error) {
            throw new Error('Sites to fetch from: enter addresses such as https://api.example.com.');
        }
        const local = site.hostname === 'localhost' || site.hostname === '127.0.0.1';
        if ((site.protocol !== 'https:' && !(local && site.protocol === 'http:')) || site.username || site.password || site.hostname.includes('*')) {
            throw new Error('Sites to fetch from: use https:// addresses. http:// is allowed for localhost only.');
        }
        if (!out.includes(site.origin)) {
            out.push(site.origin);
        }
    }
    if (!out.length || out.length > MAX_WEB_ORIGINS) {
        throw new Error('Sites to fetch from: list 1 to ' + MAX_WEB_ORIGINS + ' sites.');
    }
    return out;
}

/*
 * web_request(origins, url) -> response text from an allowed origin. Copied into exports, so it
 * may not use anything outside itself.
 */
export async function web_request(origins, url) {
    const target = new URL(String(url));
    if (!origins.includes(target.origin)) {
        throw new Error('Add ' + target.origin + ' to the sites this extension may fetch from.');
    }
    let response;
    try {
        response = await fetch(target.href, { credentials: 'omit', signal: AbortSignal.timeout(15000) });
    } catch (error) {
        throw new Error('Could not reach ' + target.hostname + '. ' + error.message);
    }
    if (!response.ok) {
        throw new Error(target.hostname + ' answered with HTTP ' + response.status + '.');
    }
    const text = await response.text();
    if (text.length > 1000000) {
        throw new Error('The answer from ' + target.hostname + ' is too large.');
    }
    return text;
}
