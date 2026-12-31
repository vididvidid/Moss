'use strict';
/*
 * Websites as people write them ("example.com") and as Chrome wants them ("*://*.example.com/*").
 */
import { is_match_pattern } from './meta.js';

const EVERYWHERE = ['<all_urls>', '*://*/*', 'http*://*/*'];

/*
 * site_pattern(text) -> the match pattern for a website, address or pattern; throws when it is none
 */
export function site_pattern(text) {
    const value = text.trim();
    // An address ending in "/" means everything under it. Taken literally it is one page only.
    if (!value.endsWith('/') && is_match_pattern(value)) {
        return value;
    }
    if (/^(all|every|any) (websites?|sites?)$/i.test(value)) {
        return '*://*/*';
    }
    const host = /^(?:\*\.|www\.)?((?:[a-z0-9-]+\.)+[a-z0-9-]+|localhost)\/?$/i.exec(value);
    if (host !== null) {
        const name = host[1].toLowerCase();
        return name === 'localhost' || /^[0-9.]+$/.test(name) ? `*://${name}/*` : `*://*.${name}/*`;
    }
    if (/^https?:\/\//i.test(value) && URL.canParse(value)) {
        const url = new URL(value);
        const pattern = `${url.protocol}//${url.hostname}${url.pathname === '/' ? '/' : url.pathname}*`;
        if (is_match_pattern(pattern)) {
            return pattern;
        }
    }
    throw new Error(`"${value}" is not a website. Try example.com.`);
}

/*
 * site_label(pattern) -> how to say a match pattern in a list
 */
export function site_label(pattern) {
    if (EVERYWHERE.includes(pattern) || /^https?:\/\/\*\/\*$/.test(pattern)) {
        return 'All websites';
    }
    if (/^\/.*\/$/.test(pattern)) {
        // A regular expression says nothing to most people; the website named in it does.
        const named = /(?:[a-z0-9-]+\\\.)+[a-z]{2,}/i.exec(pattern);
        return named === null ? 'Some addresses' : named[0].replaceAll('\\', '');
    }
    const parts = /^[a-z*]+:\/\/(?:\*\.)?([^/]+)\//i.exec(pattern);
    return parts === null ? pattern : parts[1];
}

/*
 * plain_site(pattern) -> the website's plain name when typing that name means the same
 * pattern, else the pattern itself
 */
export function plain_site(pattern) {
    const name = pattern === '*://*/*' ? 'all websites' : site_label(pattern);
    try {
        return site_pattern(name) === pattern ? name : pattern;
    } catch (error) {
        return pattern;
    }
}

/*
 * site_summary(meta) -> one short line saying where a script runs
 */
export function site_summary(meta) {
    if (meta.sandbox === 'extension') {
        return 'Works in the background';
    }
    const names = [];
    for (const pattern of meta.match.concat(meta.include)) {
        const name = site_label(pattern);
        if (name === 'All websites') {
            return name;
        }
        if (!names.includes(name)) {
            names.push(name);
        }
    }
    if (names.length === 0) {
        return 'No websites chosen';
    }
    return names.slice(0, 2).join(', ') + (names.length > 2 ? ` and ${names.length - 2} more` : '');
}
