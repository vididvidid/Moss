'use strict';
/*
 * Extensions that change a website: dark mode, ad hiding, helpers for one service. Each is
 * ordinary code that people can edit, and the AI is shown the same recipes as examples.
 *
 * struct recipe {
 *     title, note, icon: string;     how it is offered under New extension
 *     category: string;              where the Chrome Web Store would list it
 *     hint: string;                  optional: shown to the AI as an example with this advice
 *     website: struct website;       see ai-site.js
 * }
 */
import { APP_RECIPES } from './site-recipes-apps.js';
import { DAILY_RECIPES } from './site-recipes-daily.js';
import { WANTED_RECIPES } from './site-recipes-wanted.js';

// Turns light pages dark on any site: flip the lightness, then flip pictures back.
const DARK_CSS = `html {
    background: #ffffff !important;
    filter: invert(0.9) hue-rotate(180deg) !important;
}
/* Pictures and videos are flipped twice, so they keep their real colours. */
img, video, picture > img, canvas, svg image, [style*="background-image"] {
    filter: invert(1) hue-rotate(180deg) !important;
}`;

const DARK_CODE = `const style = GM_addStyle(css);
style.disabled = GM_getValue('off', false);

/*
 * toggle() — switch dark mode and remember the choice
 */
function toggle() {
    style.disabled = !style.disabled;
    GM_setValue('off', style.disabled);
}

GM_registerMenuCommand('Dark mode on or off', toggle);`;

const HIDE_CSS = `/* One line for each part to hide. "." means a class and "#" means an id. */
.advertisement, .ad-banner, .ads, [id^="google_ads"], ins.adsbygoogle,
.newsletter-popup {
    display: none !important;
}`;

const VIDEO_CSS = `#masthead-ad, #player-ads, ytd-ad-slot-renderer, ytd-in-feed-ad-layout-renderer,
ytd-banner-promo-renderer, ytd-promoted-sparkles-web-renderer, .ytp-ad-overlay-container,
ytd-rich-item-renderer:has(ytd-ad-slot-renderer),
ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-ads"] {
    display: none !important;
}`;

const VIDEO_CODE = `GM_addStyle(css);
let muted_by_us = false;

/*
 * skip_ad() — jump to the end of a video ad, and give the sound back afterwards
 */
function skip_ad() {
    const player = document.querySelector('.html5-video-player');
    const video = player ? player.querySelector('video') : null;
    if (!video) {
        return;
    }
    if (player.classList.contains('ad-showing')) {
        if (!video.muted) {
            video.muted = true;
            muted_by_us = true;
        }
        if (Number.isFinite(video.duration) && video.currentTime < video.duration - 0.2) {
            video.currentTime = video.duration;
        }
        const button = player.querySelector('.ytp-ad-skip-button, .ytp-ad-skip-button-modern, .ytp-skip-ad-button');
        if (button) {
            button.click();
        }
    } else if (muted_by_us) {
        video.muted = false;
        muted_by_us = false;
    }
}

setInterval(skip_ad, 300);`;

const SHEET_CODE = `/*
 * read_csv(text) -> rows of cells, with quoted commas and line breaks respected
 */
function read_csv(text) {
    const rows = [[]];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (quoted && c === '"' && text[i + 1] === '"') {
            cell += '"';
            i++;
        } else if (c === '"') {
            quoted = !quoted;
        } else if (!quoted && (c === ',' || c === '\\n')) {
            rows[rows.length - 1].push(cell);
            cell = '';
            if (c === '\\n') {
                rows.push([]);
            }
        } else if (c !== '\\r') {
            cell += c;
        }
    }
    rows[rows.length - 1].push(cell);
    return rows;
}

/*
 * read_sheet() -> rows of the open tab. The grid is drawn as a picture, so the cells
 * come from Google's own CSV address, using the access you already have.
 */
async function read_sheet() {
    const id = location.pathname.split('/d/')[1].split('/')[0];
    const tab = /gid=(\\d+)/.exec(location.href);
    const answer = await fetch('/spreadsheets/d/' + id + '/gviz/tq?tqx=out:csv&gid=' + (tab ? tab[1] : '0'));
    if (!answer.ok) {
        throw new Error('This sheet could not be read.');
    }
    return read_csv(await answer.text());
}

/*
 * summary(rows) -> one line for the size, then total and average of each number column
 */
function summary(rows) {
    // Google adds empty columns at the end, so count up to the last one with something in it.
    let used = 0;
    for (const row of rows) {
        for (let column = used; column < row.length; column++) {
            if (row[column].trim() !== '') {
                used = column + 1;
            }
        }
    }
    const lines = [(rows.length - 1) + ' rows, ' + used + ' columns'];
    for (let column = 0; column < used; column++) {
        let total = 0;
        let count = 0;
        for (let i = 1; i < rows.length; i++) {
            const value = (rows[i][column] || '').replace(/[,$€£₹%\\s]/g, '');
            if (value !== '' && Number.isFinite(Number(value))) {
                total += Number(value);
                count++;
            }
        }
        if (count > 0 && count >= (rows.length - 1) / 2) {
            const average = Math.round(total / count * 100) / 100;
            lines.push(rows[0][column] + ': total ' + Math.round(total * 100) / 100 + ', average ' + average);
        }
    }
    return lines.join('\\n');
}

const text = document.createElement('div');
text.style.whiteSpace = 'pre-line';
text.textContent = 'Choose Summarize to read this tab.';

/*
 * run() — read the sheet and show the summary
 */
async function run() {
    text.textContent = 'Reading…';
    try {
        text.textContent = summary(await read_sheet());
    } catch (error) {
        text.textContent = error.message;
    }
}

panel({ title: 'Sheet summary', body: text, position: 'bottom-right', width: 280, actions: [{ label: 'Summarize', on_click: run, variant: 'primary' }] });`;

const PROXY_CODE = `// Your own server. Ask your VPN or proxy provider for these three values.
const SCHEME = 'https'; // https, http, socks5 or socks4
const HOST = 'proxy.example.com'; // The address of your server
const PORT = 443; // The number after the address

/*
 * connect() — send the browser's traffic through the server
 */
async function connect() {
    await moss.chrome.proxy.settings.set({
        scope: 'regular',
        value: { mode: 'fixed_servers', rules: { singleProxy: { scheme: SCHEME, host: HOST, port: PORT }, bypassList: ['localhost', '127.0.0.1'] } },
    });
    GM_notification({ title: 'Connected', text: 'Using ' + HOST });
}

/*
 * disconnect() — go back to the normal connection
 */
async function disconnect() {
    await moss.chrome.proxy.settings.clear({ scope: 'regular' });
    GM_notification({ title: 'Disconnected', text: 'Using your normal connection' });
}

GM_registerMenuCommand('Connect', connect);
GM_registerMenuCommand('Disconnect', disconnect);`;

export const RECIPES = {
    dark_site: {
        title: 'Dark mode for a website', note: 'Turns a bright site dark', icon: 'moon', category: 'Accessibility',
        hint: 'Dark mode or other colours. This filter works on any light site, so use it unless you know the site\'s own colours well.',
        website: { name: 'Dark mode', description: 'Turns a bright website dark', sites: [], early: true, css: DARK_CSS, code: DARK_CODE },
    },
    hide_parts: {
        title: 'Remove ads and clutter', note: 'Hides parts of a website', icon: 'focus', category: 'Tools',
        hint: 'Hiding ads, popups, feeds or sidebars. CSS alone also covers parts that load later.',
        website: { name: 'Clean page', description: 'Hides ads and clutter', sites: [], early: true, css: HIDE_CSS, code: 'GM_addStyle(css);' },
    },
    video_ads: {
        title: 'YouTube ad remover', note: 'Hides ads and skips video ads', icon: 'play', category: 'Privacy & Security',
        hint: 'YouTube. It loads pages without a reload, so check again on a timer or a MutationObserver.',
        website: { name: 'YouTube ad remover', description: 'Hides ads on YouTube and skips video ads', sites: ['youtube.com'], early: true, css: VIDEO_CSS, code: VIDEO_CODE },
    },
    sheet_summary: {
        title: 'Google Sheets helper', note: 'Totals for the open sheet', icon: 'count', category: 'Workflow & Planning',
        hint: 'Google Sheets. The grid is a canvas, so read cells through the gviz CSV address as here. This can read cells but not change them.',
        website: { name: 'Sheet summary', description: 'Shows totals and averages for the open Google Sheet', sites: ['https://docs.google.com/spreadsheets/'], uses: ['moss/ui/panel as panel'], code: SHEET_CODE },
    },
    proxy_switch: {
        title: 'VPN or proxy switch', note: 'Connects to your own server', icon: 'shield', category: 'Privacy & Security',
        hint: 'VPN or proxy. An extension can only send traffic to a server the user already has, so say so in summary. It starts working after Export. Use placeholders for the server and never invent one.',
        website: { name: 'Proxy switch', description: 'Connects the browser to your own proxy server', background: true, code: PROXY_CODE },
    },
    ...DAILY_RECIPES,
    ...WANTED_RECIPES,
    ...APP_RECIPES,
};
