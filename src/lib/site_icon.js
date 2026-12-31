'use strict';
/*
 * Moss grows on a website's tab icon while an extension runs there. The site's own icon stays
 * readable under the cap, and comes back when nothing runs any more.
 */
import { to_base64 } from './sources.js';

const MARK = 'moss-cap'; // tells Moss's icons apart from the site's own
const LARGEST = 300000;  // bytes; tab icons are far smaller

const CAP = '<g fill="#3FA34D"><rect x="76" y="118" width="360" height="100" rx="50"/><circle cx="106" cy="140" r="30"/><circle cx="158" cy="116" r="34"/>' +
    '<circle cx="222" cy="106" r="34"/><circle cx="290" cy="106" r="34"/><circle cx="352" cy="116" r="34"/><circle cx="406" cy="140" r="30"/>' +
    '<rect x="84" y="170" width="44" height="128" rx="22"/><rect x="194" y="190" width="36" height="58" rx="18"/><rect x="300" y="190" width="32" height="44" rx="16"/>' +
    '<rect x="386" y="170" width="42" height="96" rx="21"/></g><g fill="#fff"><ellipse cx="208" cy="166" rx="24" ry="28"/><ellipse cx="304" cy="166" rx="24" ry="28"/></g>' +
    '<g fill="#13201A"><circle cx="213" cy="171" r="15"/><circle cx="309" cy="171" r="15"/></g>';

/*
 * capped_icon(picture, letter) -> SVG address of the site's icon under a cap of moss; a site
 * without an icon gets a tile with its first letter
 */
export function capped_icon(picture, letter) {
    const under = picture
        ? `<image x="96" y="150" width="320" height="320" href="${picture}"/>`
        : '<rect x="99" y="153" width="314" height="314" rx="76" fill="#fff" stroke="#ddd8c8" stroke-width="6"/>' +
            `<text x="256" y="425" font-family="sans-serif" font-weight="700" font-size="190" text-anchor="middle" fill="#13201A">${/^[A-Z0-9]$/.test(letter) ? letter : ''}</text>`;
    return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" id="${MARK}" viewBox="52 64 408 408">${under}${CAP}</svg>`);
}

/*
 * read_picture(address) -> the icon as a data address, or '' when it cannot be read
 */
async function read_picture(address) {
    if (/^data:image\/[\w.+-]+[;,]/.test(address)) {
        return address.length < LARGEST ? address.replace(/"/g, '%22').replace(/</g, '%3C').replace(/&/g, '%26') : '';
    }
    if (!/^https?:/.test(address)) {
        return '';
    }
    try {
        const answer = await fetch(address, { credentials: 'omit' });
        const type = (answer.headers.get('content-type') || '').split(';')[0].trim();
        const bytes = new Uint8Array(await answer.arrayBuffer());
        if (!answer.ok || !/^(image\/[\w.+-]+|application\/octet-stream)$/.test(type) || bytes.length === 0 || bytes.length > LARGEST) {
            return '';
        }
        return 'data:' + (type.startsWith('image/') ? type : 'image/x-icon') + ';base64,' + to_base64(bytes);
    } catch (error) {
        return '';
    }
}


/*
 * read_page() — runs in the website -> { capped, address, fresh }: is the cap on, where the
 * site's own icon is, and did the site bring a new icon since
 */
function read_page() {
    const own = document.querySelectorAll('link[rel~="icon" i]:not([data-moss-icon])');
    const kept = document.querySelectorAll('link[data-moss-rel]');
    const links = own.length ? own : kept;
    return {
        capped: document.querySelector('link[data-moss-icon]') !== null,
        address: links.length ? links[links.length - 1].href : new URL('/favicon.ico', location.href).href,
        fresh: own.length > 0,
    };
}

/*
 * put_on(address) — runs in the website: show this icon, keeping the site's own links for later
 */
function put_on(address) {
    for (const link of document.querySelectorAll('link[rel~="icon" i]:not([data-moss-icon])')) {
        link.dataset.mossRel = link.rel;
        link.rel = 'moss-kept';
    }
    const before = document.querySelector('link[data-moss-icon]');
    if (before !== null) {
        before.remove();
    }
    const mine = document.createElement('link');
    mine.dataset.mossIcon = '';
    mine.rel = 'icon';
    mine.type = 'image/svg+xml';
    mine.href = address;
    (document.head || document.documentElement).append(mine);
}

/*
 * take_off() — runs in the website: give it its own icon back
 */
function take_off() {
    const mine = document.querySelector('link[data-moss-icon]');
    if (mine === null) {
        return;
    }
    mine.remove();
    const kept = document.querySelectorAll('link[data-moss-rel]');
    for (const link of kept) {
        link.rel = link.dataset.mossRel;
        delete link.dataset.mossRel;
        link.replaceWith(link.cloneNode()); // a fresh link makes Chrome read it again
    }
    if (kept.length === 0) {
        const plain = document.createElement('link');
        plain.rel = 'icon';
        plain.href = '/favicon.ico';
        (document.head || document.documentElement).append(plain);
    }
}

/*
 * update_site_icon(tab, on) — put the cap on a tab's icon, or take it off. Safe to call often.
 */
export async function update_site_icon(tab, on) {
    if (!/^https?:/.test(tab.url || '') || (!on && !(tab.favIconUrl || '').includes(MARK))) {
        return;
    }
    const target = { tabId: tab.id };
    if (!on) {
        await chrome.scripting.executeScript({ target, func: take_off });
        return;
    }
    const [answer] = await chrome.scripting.executeScript({ target, func: read_page });
    const page = answer.result;
    if (page.capped && !page.fresh) {
        return;
    }
    const letter = new URL(tab.url).hostname.replace(/^www\./, '').slice(0, 1).toUpperCase();
    const address = capped_icon(await read_picture(page.address), letter);
    await chrome.scripting.executeScript({ target, func: put_on, args: [address] });
}
