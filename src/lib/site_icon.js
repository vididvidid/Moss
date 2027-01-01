'use strict';
/*
 * Moss grows on a website's tab icon while an extension runs there. The site's own icon stays
 * readable under the cap, and comes back when nothing runs any more.
 */
import { to_base64 } from './sources.js';

const MARK = 'moss-cap'; // tells Moss's icons apart from the site's own
const LARGEST = 300000;  // bytes; tab icons are far smaller

/*
 * struct cover {
 *     picture: string;   where the website's own icon goes: x, y, width, height
 *     moss: string;      the drawing on top of it
 * }
 * full: an extension made for this website runs there. some: only ones for all websites do.
 */
const COVERS = {
    full: {
        picture: 'x="100" y="136" width="312" height="312"',
        moss: '<g fill="#2F8A40"><rect x="66" y="150" width="62" height="270" rx="31"/><rect x="384" y="150" width="62" height="250" rx="31"/><rect x="70" y="404" width="372" height="58" rx="29"/>' +
            '<circle cx="120" cy="410" r="34"/><circle cx="196" cy="424" r="28"/><circle cx="318" cy="424" r="30"/><circle cx="396" cy="404" r="38"/></g>' +
            '<g fill="#3FA34D"><rect x="68" y="112" width="376" height="112" rx="54"/><circle cx="102" cy="134" r="34"/><circle cx="158" cy="110" r="36"/><circle cx="222" cy="102" r="36"/>' +
            '<circle cx="290" cy="102" r="36"/><circle cx="354" cy="110" r="36"/><circle cx="410" cy="134" r="34"/><rect x="70" y="170" width="50" height="150" rx="25"/>' +
            '<rect x="180" y="190" width="40" height="72" rx="20"/><rect x="300" y="190" width="36" height="54" rx="18"/><rect x="392" y="170" width="48" height="120" rx="24"/></g>' +
            '<g fill="#fff"><ellipse cx="208" cy="162" rx="27" ry="31"/><ellipse cx="304" cy="162" rx="27" ry="31"/></g><g fill="#13201A"><circle cx="213" cy="168" r="17"/><circle cx="309" cy="168" r="17"/></g>',
    },
    some: {
        picture: 'x="72" y="92" width="368" height="368"',
        moss: '<g fill="#3FA34D"><rect x="60" y="82" width="246" height="52" rx="26"/><rect x="60" y="90" width="48" height="176" rx="24"/><rect x="124" y="100" width="36" height="96" rx="18"/>' +
            '<rect x="196" y="100" width="30" height="62" rx="15"/><circle cx="98" cy="122" r="38"/><circle cx="152" cy="98" r="34"/><circle cx="214" cy="98" r="30"/><circle cx="268" cy="104" r="26"/></g>',
    },
};

/*
 * mossy_icon(picture, letter, amount) -> SVG address of the site's icon under 'full' or 'some'
 * moss; a site without an icon gets a tile with its first letter
 */
export function mossy_icon(picture, letter, amount) {
    const cover = COVERS[amount];
    const under = picture
        ? `<image ${cover.picture} href="${picture}"/>`
        : `<rect ${cover.picture} rx="76" fill="#fff" stroke="#ddd8c8" stroke-width="6"/>` +
            `<text x="256" y="395" font-family="sans-serif" font-weight="700" font-size="190" text-anchor="middle" fill="#13201A">${/^[A-Z0-9]$/.test(letter) ? letter : ''}</text>`;
    return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" id="${MARK}" viewBox="52 64 408 408">${under}${cover.moss}</svg>`);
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
 * read_page() — runs in the website -> { amount, address, fresh }: how much moss is on, where
 * the site's own icon is, and did the site bring a new icon since
 */
function read_page() {
    const own = document.querySelectorAll('link[rel~="icon" i]:not([data-moss-icon])');
    const kept = document.querySelectorAll('link[data-moss-rel]');
    const links = own.length ? own : kept;
    const mine = document.querySelector('link[data-moss-icon]');
    return {
        amount: mine === null ? '' : mine.dataset.mossIcon,
        address: links.length ? links[links.length - 1].href : new URL('/favicon.ico', location.href).href,
        fresh: own.length > 0,
    };
}

/*
 * put_on(address, amount) — runs in the website: show this icon, keeping the site's own links for later
 */
function put_on(address, amount) {
    for (const link of document.querySelectorAll('link[rel~="icon" i]:not([data-moss-icon])')) {
        link.dataset.mossRel = link.rel;
        link.rel = 'moss-kept';
    }
    const before = document.querySelector('link[data-moss-icon]');
    if (before !== null) {
        before.remove();
    }
    const mine = document.createElement('link');
    mine.dataset.mossIcon = amount;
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
 * update_site_icon(tab, amount) — 'full' or 'some' moss on a tab's icon, or '' to take it off.
 * Safe to call often.
 */
export async function update_site_icon(tab, amount) {
    if (!/^https?:/.test(tab.url || '') || (amount === '' && !(tab.favIconUrl || '').includes(MARK))) {
        return;
    }
    const target = { tabId: tab.id };
    if (amount === '') {
        await chrome.scripting.executeScript({ target, func: take_off });
        return;
    }
    const [answer] = await chrome.scripting.executeScript({ target, func: read_page });
    const page = answer.result;
    if (page.amount === amount && !page.fresh) {
        return;
    }
    const letter = new URL(tab.url).hostname.replace(/^www\./, '').slice(0, 1).toUpperCase();
    const address = mossy_icon(await read_picture(page.address), letter, amount);
    await chrome.scripting.executeScript({ target, func: put_on, args: [address, amount] });
}
