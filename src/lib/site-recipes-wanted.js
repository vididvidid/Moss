'use strict';
/*
 * Ready-made website extensions for what people ask for most and the other two files leave open.
 * Same shape as in site-recipes.js. docs/studio.md says how they were chosen.
 */

const SWITCH_CODE = `const style = GM_addStyle(css);
style.disabled = GM_getValue('off', false);

/*
 * toggle() — on or off, and remember the choice
 */
function toggle() {
    style.disabled = !style.disabled;
    GM_setValue('off', style.disabled);
}

GM_registerMenuCommand('Turn it on or off here', toggle);`;

// One see-through sheet of color over the whole page. It works on any website, light or dark.
const MOOD_CSS = `html::after {
    content: "";
    position: fixed;
    inset: 0;
    z-index: 2147483647;
    pointer-events: none;
    background: #ff6f5e;
    mix-blend-mode: multiply;
}`;

const SHORTS_CSS = `ytd-reel-shelf-renderer, ytd-rich-shelf-renderer[is-shorts], grid-shelf-view-model:has(a[href^="/shorts"]),
ytd-video-renderer:has(a[href^="/shorts"]), ytd-rich-item-renderer:has(a[href^="/shorts"]),
ytd-guide-entry-renderer:has(a[title="Shorts"]), ytd-mini-guide-entry-renderer[aria-label="Shorts"],
yt-chip-cloud-chip-renderer:has([title="Shorts"]) {
    display: none !important;
}`;

const COOKIE_CSS = `/* The banners of the services most websites use. Add a line for one that is missing. */
#onetrust-consent-sdk, #CybotCookiebotDialog, #CybotCookiebotDialogBodyUnderlay, #didomi-host,
#qc-cmp2-container, .qc-cmp2-container, [id^="sp_message_container"], #usercentrics-root, #usercentrics-cmp-ui,
#truste-consent-track, .truste_overlay, .truste_box_overlay, #cookie-law-info-bar, .cky-consent-container,
.cky-overlay, #cmplz-cookiebanner-container, .cc-window, .osano-cm-window, #iubenda-cs-banner, .fc-consent-root,
#cookie-banner, #cookie-notice, #cookie-consent, .cookie-banner, .cookie-notice, .cookie-consent {
    display: none !important;
}
/* Some of them also stop the page from scrolling. */
html.sp-message-open, html.sp-message-open body, body.didomi-popup-open, body.qc-cmp-ui-showing {
    overflow: auto !important;
    position: static !important;
}`;

const SEARCH_CSS = `#tads, #tadsb, #bottomads {
    display: none !important;
}`;

const SEARCH_CODE = `GM_addStyle(css);
// "udm=14" is Google's own "Web" view: links only, without the AI answer.
const page = new URL(location.href);
if (page.pathname === '/search' && !page.searchParams.has('udm') && !page.searchParams.has('tbm') && !GM_getValue('off', false)) {
    page.searchParams.set('udm', '14');
    location.replace(page.href);
}

GM_registerMenuCommand('Only links, on or off', function () {
    GM_setValue('off', !GM_getValue('off', false));
});`;

const HIDE_WORDS_CODE = String.raw`// What counts as one post. Add the name of a part for other websites.
const POSTS = 'article, shreddit-post, ytd-rich-item-renderer, ytd-video-renderer, yt-lockup-view-model, tr.athing, .feed-shared-update-v2, .post, .card';
const box = document.createElement('textarea');
box.value = GM_getValue('words', '');
box.placeholder = 'One word or phrase on each line';
box.setAttribute('aria-label', 'Words to hide');
box.style.cssText = 'box-sizing:border-box;width:100%;height:90px;padding:8px;font:inherit;border:1px solid #8886;border-radius:8px;resize:vertical;background:transparent;color:inherit';
const count = document.createElement('p');
count.style.margin = '8px 0 0';
GM_addStyle('[data-hidden-word] { display: none !important; }');

/*
 * check() — hide the posts with one of the words, and show the others again
 */
function check() {
    const words = [];
    for (const line of box.value.toLowerCase().split('\n')) {
        if (line.trim() !== '') {
            words.push(line.trim());
        }
    }
    let hidden = 0;
    for (const post of document.querySelectorAll(POSTS)) {
        const text = post.textContent.toLowerCase();
        const found = words.some(function (word) { return text.includes(word); });
        post.toggleAttribute('data-hidden-word', found);
        hidden += found ? 1 : 0;
    }
    const message = hidden === 1 ? '1 post hidden here' : hidden + ' posts hidden here';
    if (count.textContent !== message) {
        count.textContent = message;
    }
}

box.addEventListener('input', function () {
    GM_setValue('words', box.value);
    check();
});
box.addEventListener('keydown', function (event) { event.stopPropagation(); });
const body = document.createElement('div');
body.append(box, count);
panel({ id: 'hide-words', title: 'Hide posts with', body, position: 'bottom-right', width: 260 });
check();
setInterval(check, 1000); // posts that load later`;

const LIMIT_CODE = String.raw`// Minutes a day for this website.
const MINUTES = 20;
const MORE = 5;
let cover = null;

/*
 * used() -> the seconds used today and the extra ones allowed
 */
function used() {
    const today = new Date().toDateString();
    const kept = GM_getValue('time', null);
    return kept && kept.day === today ? kept : { day: today, seconds: 0, extra: 0 };
}

/*
 * show_cover() — cover the page and stop its videos
 */
function show_cover() {
    for (const video of document.querySelectorAll('video, audio')) {
        video.pause();
    }
    if (cover !== null) {
        return;
    }
    cover = document.createElement('div');
    cover.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;display:grid;place-content:center;justify-items:center;gap:16px;background:#0d2b1f;color:#f4f6ec;font:400 20px/1.5 system-ui,sans-serif;text-align:center';
    const title = document.createElement('strong');
    title.textContent = 'That was your time here for today';
    title.style.fontSize = '28px';
    const more = document.createElement('button');
    more.textContent = MORE + ' more minutes';
    more.style.cssText = 'font:600 16px system-ui,sans-serif;padding:12px 20px;border:1px solid #f4f6ec88;border-radius:999px;background:transparent;color:inherit;cursor:pointer';
    more.addEventListener('click', function () {
        const time = used();
        time.extra = time.seconds - MINUTES * 60 + MORE * 60;
        GM_setValue('time', time);
        cover.remove();
        cover = null;
    });
    cover.append(title, more);
    document.documentElement.append(cover);
}

/*
 * tick() — count only while the page is in view
 */
function tick() {
    const time = used();
    if (time.seconds >= MINUTES * 60 + time.extra) {
        show_cover();
    } else if (document.visibilityState === 'visible') {
        time.seconds++;
        GM_setValue('time', time);
    }
}

tick();
setInterval(tick, 1000);`;

// A small button beside selected text. Each use gives it a label and says what a press does.
const SELECTION_CODE = String.raw`const button = document.createElement('button');
button.style.cssText = 'all:initial;position:fixed;z-index:2147483647;display:none;font:600 14px system-ui,sans-serif;padding:8px 14px;border-radius:999px;background:#0a5c36;color:#fff;cursor:pointer;box-shadow:0 4px 16px #0004';

/*
 * selected() -> the selected words
 */
function selected() {
    return String(document.getSelection()).trim();
}

/*
 * place() — put the button under the selection, or hide it
 */
function place() {
    const text = selected();
    if (text === '') {
        button.style.display = 'none';
        return;
    }
    const box = document.getSelection().getRangeAt(0).getBoundingClientRect();
    button.style.display = 'block';
    button.style.left = Math.max(8, Math.min(innerWidth - 140, box.left)) + 'px';
    button.style.top = Math.max(8, Math.min(innerHeight - 48, box.bottom + 8)) + 'px';
}

document.addEventListener('mouseup', function () { setTimeout(place, 0); });
document.addEventListener('scroll', function () { button.style.display = 'none'; }, { passive: true });
button.addEventListener('mousedown', function (event) { event.preventDefault(); }); // keep the selection
document.documentElement.append(button);
`;

const TRANSLATE_CODE = SELECTION_CODE + String.raw`
// Your language, such as "en", "hi" or "es".
const LANGUAGE = navigator.language.split('-')[0];
button.textContent = 'Translate';
button.addEventListener('click', function () {
    const text = selected().slice(0, 4000);
    button.style.display = 'none';
    window.open('https://translate.google.com/?sl=auto&tl=' + LANGUAGE + '&text=' + encodeURIComponent(text), '_blank', 'noopener');
});`;

const ALOUD_CODE = SELECTION_CODE + String.raw`
button.textContent = 'Read aloud';
button.addEventListener('click', function () {
    if (speechSynthesis.speaking) {
        speechSynthesis.cancel();
        button.textContent = 'Read aloud';
        return;
    }
    // Sentence by sentence: the browser stops in the middle of very long texts.
    const sentences = selected().match(/[^.!?\n]+[.!?\n]*/g) || [];
    for (const sentence of sentences) {
        const words = new SpeechSynthesisUtterance(sentence);
        words.lang = document.documentElement.lang || navigator.language;
        speechSynthesis.speak(words);
    }
    button.textContent = 'Stop';
    const waiting = setInterval(function () {
        if (!speechSynthesis.speaking) {
            clearInterval(waiting);
            button.textContent = 'Read aloud';
        }
    }, 500);
});
addEventListener('pagehide', function () { speechSynthesis.cancel(); });`;

const DOWNLOAD = String.raw`/*
 * download(name, text, type) — save text as a file
 */
function download(name, text, type) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([text], { type }));
    link.download = name;
    link.click();
    setTimeout(function () { URL.revokeObjectURL(link.href); }, 10000);
}

/*
 * file_name() -> the title of the page, as a file name
 */
function file_name() {
    return document.title.replace(/[^\p{L}\p{N} -]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'page';
}
`;

const TABLE_CODE = DOWNLOAD + String.raw`
/*
 * table_text(table) -> the table as CSV, which Excel and Google Sheets open
 */
function table_text(table) {
    const lines = [];
    for (const row of table.rows) {
        const cells = [];
        for (const cell of row.cells) {
            let text = cell.innerText.replace(/\s+/g, ' ').trim();
            if (/^[=@]/.test(text)) {
                text = "'" + text; // words of a website must not run as a formula
            }
            cells.push('"' + text.replaceAll('"', '""') + '"');
        }
        lines.push(cells.join(','));
    }
    return lines.join('\r\n');
}

const seen = new WeakSet();

/*
 * add_buttons() — one button above each real table
 */
function add_buttons() {
    for (const table of document.querySelectorAll('table')) {
        if (seen.has(table) || table.rows.length < 2 || table.rows[0].cells.length < 2 || table.querySelector('table')) {
            continue;
        }
        seen.add(table);
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = 'Save for Excel';
        button.style.cssText = 'all:initial;display:inline-block;margin:4px 0;padding:6px 12px;border-radius:999px;background:#0a5c36;color:#fff;font:600 13px system-ui,sans-serif;cursor:pointer';
        button.addEventListener('click', function () {
            // The first sign tells Excel that the file has letters of every language.
            download(file_name() + '.csv', '\ufeff' + table_text(table), 'text/csv');
        });
        table.before(button);
    }
}

add_buttons();
setInterval(add_buttons, 1500); // tables that load later`;

const PAGE_CODE = DOWNLOAD + String.raw`
const SKIP = 'script, style, noscript, nav, aside, footer, form, button, svg, iframe, [hidden], [aria-hidden="true"]';

/*
 * words_of(part) -> its text on one line, with links as [words](address)
 */
function words_of(part) {
    let out = '';
    for (const node of part.childNodes) {
        if (node.nodeType === Node.TEXT_NODE) {
            out += node.textContent;
        } else if (node.nodeType === Node.ELEMENT_NODE && !node.matches(SKIP)) {
            const words = words_of(node);
            out += node.matches('a[href^="http"]') && words.trim() !== '' ? '[' + words.trim() + '](' + node.href + ')' : words;
        }
    }
    return out.replace(/\s+/g, ' ');
}

/*
 * page_text() -> the article as plain text, with # before headings and - before list items
 */
function page_text() {
    const main = document.querySelector('article, main, [role="main"]') || document.body;
    const lines = ['# ' + document.title, location.href];
    for (const part of main.querySelectorAll('h1, h2, h3, h4, p, li, pre, blockquote')) {
        if (part.closest(SKIP) || part.parentElement.closest('p, li, blockquote, pre')) {
            continue;
        }
        const words = part.tagName === 'PRE' ? part.textContent : words_of(part).trim();
        if (words !== '') {
            const level = /^H([1-4])$/.exec(part.tagName);
            lines.push((level ? '#'.repeat(Number(level[1])) + ' ' : part.tagName === 'LI' ? '- ' : part.tagName === 'BLOCKQUOTE' ? '> ' : '') + words);
        }
    }
    return lines.join('\n\n');
}

GM_registerMenuCommand('Save this page as a text file', function () { download(file_name() + '.md', page_text(), 'text/markdown'); });
GM_registerMenuCommand('Copy this page as text', function () { GM_setClipboard(page_text()); });`;

const COPY_CSS = `* {
    user-select: text !important;
    -webkit-user-select: text !important;
}`;

const COPY_CODE = `GM_addStyle(css);
// The website never hears about these, so it cannot stop them.
for (const name of ['contextmenu', 'copy', 'cut', 'selectstart', 'dragstart']) {
    window.addEventListener(name, function (event) { event.stopImmediatePropagation(); }, true);
}`;

const REFRESH_CODE = String.raw`// Each page remembers its own choice.
const key = 'every:' + location.origin + location.pathname;
const CHOICES = [[0, 'Never'], [30, '30 seconds'], [60, '1 minute'], [300, '5 minutes'], [900, '15 minutes']];
const select = document.createElement('select');
select.setAttribute('aria-label', 'How often');
select.style.cssText = 'width:100%;padding:8px;font:inherit;border:1px solid #8886;border-radius:8px';
for (const [seconds, label] of CHOICES) {
    select.append(new Option(label, seconds));
}
select.value = GM_getValue(key, 0);
const text = document.createElement('p');
text.style.margin = '8px 0 0';
let left = Number(select.value);

/*
 * tick() — count down and load the page again, but never while someone is typing
 */
function tick() {
    const typing = document.activeElement !== null && document.activeElement.matches('input, textarea, [contenteditable]');
    if (Number(select.value) === 0) {
        text.textContent = 'Off';
    } else if (typing) {
        text.textContent = 'Waiting while you type';
    } else if (left <= 0) {
        location.reload();
    } else {
        text.textContent = 'Again in ' + left + ' s';
        left--;
    }
}

select.addEventListener('change', function () {
    left = Number(select.value);
    GM_setValue(key, left);
    tick();
});
const body = document.createElement('div');
body.append(select, text);
panel({ id: 'refresh', title: 'Refresh every', body, position: 'bottom-right', width: 200 });
tick();
setInterval(tick, 1000);`;

const PANEL = ['moss/ui/panel as panel'];

export const WANTED_RECIPES = {
    color_mood: {
        title: 'A color mood', note: 'Red, sepia, blue: you pick the color', icon: 'sun', category: 'Accessibility',
        website: { name: 'Color mood', description: 'Gives a whole website the mood of one color', sites: [], early: true, css: MOOD_CSS, code: SWITCH_CODE },
    },
    no_shorts: {
        title: 'YouTube without Shorts', note: 'Everything else stays', icon: 'hide', category: 'Well-being',
        website: { name: 'No Shorts', description: 'Hides Shorts on YouTube', sites: ['youtube.com'], early: true, css: SHORTS_CSS, code: 'GM_addStyle(css);' },
    },
    no_cookies: {
        title: 'No cookie banners', note: 'Hides them without agreeing', icon: 'shield', category: 'Privacy & Security',
        website: { name: 'No cookie banners', description: 'Hides cookie banners without answering them', sites: ['all websites'], early: true, css: COOKIE_CSS, code: 'GM_addStyle(css);' },
    },
    plain_search: {
        title: 'Google with only links', note: 'No AI answer, no ads', icon: 'search', category: 'Tools',
        website: { name: 'Only links', description: 'Shows Google results without the AI answer and ads', sites: ['google.com'], early: true, css: SEARCH_CSS, code: SEARCH_CODE },
    },
    hide_words: {
        title: 'Hide posts with a word', note: 'No spoilers, no politics', icon: 'clean', category: 'Social Networking',
        website: { name: 'Hide posts', description: 'Hides posts that contain your words', sites: [], uses: PANEL, code: HIDE_WORDS_CODE },
    },
    time_limit: {
        title: 'A time limit', note: '20 minutes a day, then a pause', icon: 'clock', category: 'Well-being',
        website: { name: 'Time limit', description: 'Covers a website after your minutes for the day', sites: [], code: LIMIT_CODE },
    },
    translate_text: {
        title: 'Translate what I select', note: 'Opens it in Google Translate', icon: 'translate', category: 'Tools',
        website: { name: 'Translate selection', description: 'Opens the selected words in Google Translate', sites: ['all websites'], code: TRANSLATE_CODE },
    },
    read_aloud: {
        title: 'Read it to me', note: 'Speaks the text you select', icon: 'audio', category: 'Accessibility',
        website: { name: 'Read aloud', description: 'Reads the selected text aloud', sites: ['all websites'], code: ALOUD_CODE },
    },
    save_table: {
        title: 'Save tables for Excel', note: 'A button above every table', icon: 'save', category: 'Workflow & Planning',
        website: { name: 'Save tables', description: 'Saves tables of a website for Excel or Google Sheets', sites: [], code: TABLE_CODE },
    },
    save_page: {
        title: 'Save a page as text', note: 'From the Moss menu', icon: 'text', category: 'Workflow & Planning',
        website: { name: 'Save page', description: 'Saves or copies an article as clean text', sites: ['all websites'], code: PAGE_CODE },
    },
    free_copy: {
        title: 'Allow copy and right click', note: 'On websites that block it', icon: 'note', category: 'Tools',
        website: { name: 'Allow copy', description: 'Brings back copying and the right click menu', sites: [], early: true, css: COPY_CSS, code: COPY_CODE },
    },
    auto_refresh: {
        title: 'Refresh by itself', note: 'For queues, scores and tickets', icon: 'rotate', category: 'Tools',
        website: { name: 'Auto refresh', description: 'Loads a page again every few seconds or minutes', sites: [], uses: PANEL, code: REFRESH_CODE },
    },
};
