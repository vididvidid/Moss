'use strict';
/*
 * Finding extensions whose source code is public. Greasy Fork lists userscripts; GitHub
 * lists projects. Nothing is sent until a person searches.
 *
 * struct offer {
 *     id, name, about, author: string;
 *     kind: 'script' | 'project';   a script installs at once, a project is looked into first
 *     code_url: string;             the script's code, or the project's address
 *     page_url: string;             where it can be read about
 *     installs, stars: number;
 *     license, updated: string;
 * }
 */

const FORK_API = 'https://api.greasyfork.org/en/scripts';
const GITHUB_API = 'https://api.github.com/search/repositories';
export const PAGE_SIZE = 24;

/*
 * read_json(url) -> the parsed answer; throws in plain words
 */
async function read_json(url) {
    let answer;
    try {
        answer = await fetch(url, { credentials: 'omit' });
    } catch (error) {
        throw new Error('The catalog could not be reached. Check your connection and try again.');
    }
    if (answer.status === 403 || answer.status === 429) {
        throw new Error('Too many searches in a short time. Wait a minute and try again.');
    }
    if (!answer.ok) {
        throw new Error(`The catalog answered with an error (${answer.status}). Try again later.`);
    }
    return answer.json();
}

/*
 * text_of(value, limit) -> value as one short line of text
 */
function text_of(value, limit) {
    return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, limit) : '';
}

/*
 * fork_offer(entry) -> struct offer, or null for an entry that cannot be installed
 */
export function fork_offer(entry) {
    if (!entry || entry.deleted || !/^https:\/\/update\.greasyfork\.org\/scripts\/.+\.user\.js$/.test(entry.code_url || '')) {
        return null;
    }
    const authors = [];
    for (const user of entry.users || []) {
        authors.push(text_of(user.name, 60));
    }
    return {
        id: 'fork-' + Number(entry.id), kind: 'script', name: text_of(entry.name, 120) || 'Untitled', about: text_of(entry.description, 300),
        author: authors.join(', '), code_url: entry.code_url, page_url: 'https://greasyfork.org/scripts/' + Number(entry.id),
        installs: Number(entry.total_installs) || 0, stars: 0, license: text_of(entry.license, 60), updated: text_of(entry.code_updated_at, 40),
    };
}

/*
 * github_offer(entry) -> struct offer, or null
 */
export function github_offer(entry) {
    if (!entry || !/^[\w.-]+\/[\w.-]+$/.test(entry.full_name || '')) {
        return null;
    }
    const address = 'https://github.com/' + entry.full_name;
    return {
        id: 'github-' + Number(entry.id), kind: 'project', name: text_of(entry.name, 120), about: text_of(entry.description, 300),
        author: entry.full_name.split('/')[0], code_url: address, page_url: address, installs: 0, stars: Number(entry.stargazers_count) || 0,
        license: entry.license && entry.license.spdx_id !== 'NOASSERTION' ? text_of(entry.license.spdx_id, 60) : '', updated: text_of(entry.pushed_at, 40),
    };
}

/*
 * offers_from(entries, make) -> struct offer[] without the unusable ones
 */
function offers_from(entries, make) {
    const out = [];
    for (const entry of Array.isArray(entries) ? entries : []) {
        const offer = make(entry);
        if (offer !== null) {
            out.push(offer);
        }
    }
    return out;
}

/*
 * search_market(text, place, page) -> { offers, more }; place is 'fork' or 'github'
 */
export async function search_market(text, place, page) {
    const query = encodeURIComponent(text);
    if (place === 'github') {
        const found = await read_json(`${GITHUB_API}?q=${query}+topic:userscript&sort=stars&per_page=${PAGE_SIZE}&page=${page}`);
        return { offers: offers_from(found.items, github_offer), more: found.total_count > page * PAGE_SIZE };
    }
    const entries = await read_json(`${FORK_API}.json?q=${query}&page=${page}`);
    return { offers: offers_from(entries, fork_offer), more: entries.length >= 100 };
}

/*
 * site_names(host) -> the names a website may be listed under, most exact first
 */
export function site_names(host) {
    const parts = host.toLowerCase().replace(/^www\./, '').split('.');
    const names = [parts.join('.')];
    while (parts.length > 2) {
        parts.shift();
        names.push(parts.join('.'));
    }
    return names;
}

/*
 * offers_for_site(host, page) -> { offers, more }: what people install for one website
 */
export async function offers_for_site(host, page) {
    for (const name of site_names(host)) {
        const entries = await read_json(`${FORK_API}/by-site/${encodeURIComponent(name)}.json?sort=total_installs&page=${page}`);
        if (entries.length) {
            return { offers: offers_from(entries, fork_offer), more: entries.length >= 100 };
        }
    }
    return { offers: [], more: false };
}

/*
 * short_count(count) -> "1.3M", "58K", "942"
 */
export function short_count(count) {
    if (count >= 1e6) {
        return (count / 1e6).toFixed(1).replace('.0', '') + 'M';
    }
    return count >= 1000 ? Math.round(count / 1000) + 'K' : String(count);
}
