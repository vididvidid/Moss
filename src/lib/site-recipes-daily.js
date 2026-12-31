'use strict';
/*
 * More ready-made website extensions, one or more for each large Chrome Web Store category
 * that site-recipes.js leaves open. Same shape as there; `category` is the store's name.
 */

const READ_CSS = `p, li, dd, blockquote, td {
    font-size: 1.15em !important;
    line-height: 1.75 !important;
    letter-spacing: 0.01em !important;
}
/* Text inside a list or quote is already larger. */
:is(p, li, dd, blockquote, td) :is(p, li, dd, blockquote, td) {
    font-size: 1em !important;
}
p {
    max-width: 75ch !important;
}
a:focus-visible, button:focus-visible {
    outline: 3px solid #f0a020 !important;
}`;

const SPEED_CODE = String.raw`let speed = GM_getValue('speed', 1);
const label = document.createElement('div');

/*
 * apply() — give every video on the page the chosen speed
 */
function apply() {
    for (const video of document.querySelectorAll('video')) {
        if (video.playbackRate !== speed) {
            video.playbackRate = speed;
        }
    }
}

/*
 * change(step) — faster or slower, between a quarter and four times
 */
function change(step) {
    speed = Math.min(4, Math.max(0.25, speed + step));
    GM_setValue('speed', speed);
    label.textContent = 'Playing at ' + speed + 'x';
    apply();
}

let shown = false;

/*
 * check() — show the panel once the page has a video, and keep the speed on new videos
 */
function check() {
    if (!shown && document.querySelector('video')) {
        shown = true;
        change(0);
        panel({
            id: 'speed', title: 'Video speed', body: label, position: 'bottom-right', width: 240,
            actions: [
                { label: 'Slower', on_click: function () { change(-0.25); } },
                { label: 'Faster', on_click: function () { change(0.25); }, variant: 'primary' },
            ],
        });
    }
    apply();
}

check();
setInterval(check, 1000);`;

const NOTES_CODE = String.raw`// One note for each page, without the part of the address after "#".
const key = 'note:' + location.href.split('#')[0];
const box = document.createElement('textarea');
box.value = GM_getValue(key, '');
box.placeholder = 'Write a note about this page';
box.setAttribute('aria-label', 'Note');
box.style.cssText = 'box-sizing:border-box;width:100%;height:120px;padding:8px;font:inherit;border:1px solid #8886;border-radius:8px;resize:vertical;background:transparent;color:inherit';

/*
 * keep() — save while typing, and forget an empty note
 */
function keep() {
    if (box.value.trim()) {
        GM_setValue(key, box.value);
    } else {
        GM_deleteValue(key);
    }
}

box.addEventListener('input', keep);
// Sites with keyboard shortcuts should not react to typing here.
box.addEventListener('keydown', function (event) { event.stopPropagation(); });
panel({ id: 'notes', title: 'My note', body: box, position: 'bottom-right', width: 280 });`;

const REPLIES_CODE = String.raw`// Type a shortcut in any text box and it becomes the full text. Change these to your own.
const REPLIES = {
    ';ty': 'Thank you for your message. I will get back to you soon.',
    ';meet': 'Would tomorrow at 10:00 work for a short call?',
    ';bye': 'Best regards,',
};

/*
 * replace(target, shortcut, text) — swap the shortcut before the cursor for its text. The browser
 * does the typing, so Undo works and the site notices the change.
 */
function replace(target, shortcut, text) {
    if (target.isContentEditable) {
        const selection = document.getSelection();
        for (let i = 0; i < shortcut.length; i++) {
            selection.modify('extend', 'backward', 'character');
        }
    } else {
        target.setSelectionRange(target.selectionStart - shortcut.length, target.selectionStart);
    }
    document.execCommand('insertText', false, text);
}

/*
 * before_cursor(target) -> the text left of the cursor, or '' for fields without one
 */
function before_cursor(target) {
    if (target.isContentEditable) {
        const selection = document.getSelection();
        const node = selection.focusNode;
        return node && node.nodeType === Node.TEXT_NODE ? node.data.slice(0, selection.focusOffset) : '';
    }
    const plain = target instanceof HTMLTextAreaElement || (target instanceof HTMLInputElement && ['text', 'search'].includes(target.type));
    return plain ? target.value.slice(0, target.selectionStart) : '';
}

document.addEventListener('input', function (event) {
    const target = event.composedPath()[0];
    const text = before_cursor(target);
    for (const shortcut of Object.keys(REPLIES)) {
        if (text.endsWith(shortcut)) {
            replace(target, shortcut, REPLIES[shortcut]);
            return;
        }
    }
}, true);`;

const PRICE_CODE = String.raw`/*
 * number_in(text) -> the first amount in the text, or null
 */
function number_in(text) {
    const found = /\d[\d.,\s]*/.exec(text || '');
    if (found === null) {
        return null;
    }
    let digits = found[0].replace(/\s/g, '').replace(/[.,]$/, '');
    // "1.299,00" and "1,299.00" are the same amount: the last mark with 1 or 2 digits is the decimal one.
    const cents = /[.,](\d{1,2})$/.exec(digits);
    digits = digits.slice(0, cents === null ? undefined : cents.index).replace(/[.,]/g, '');
    return Number(digits + (cents === null ? '' : '.' + cents[1]));
}

/*
 * read_price() -> { amount, shown } for the product on this page, or null
 */
function read_price() {
    const tag = document.querySelector('meta[property="product:price:amount"], meta[property="og:price:amount"], meta[itemprop="price"]');
    if (tag && number_in(tag.content) !== null) {
        return { amount: number_in(tag.content), shown: tag.content };
    }
    const places = '[itemprop="price"], .a-price .a-offscreen, .product_main .price_color, .product-price, .price--main, .price';
    for (const node of document.querySelectorAll(places)) {
        const text = (node.getAttribute('content') || node.textContent).trim();
        if (number_in(text) !== null) {
            return { amount: number_in(text), shown: text.slice(0, 30) };
        }
    }
    return null;
}

const key = 'price:' + location.origin + location.pathname;
const price = read_price();

if (price !== null) {
    const list = GM_getValue(key, []);
    const last = list[list.length - 1];
    if (!last || last.amount !== price.amount) {
        list.push({ amount: price.amount, shown: price.shown, day: new Date().toLocaleDateString() });
        GM_setValue(key, list.slice(-50));
    }
    let lowest = list[0];
    for (const entry of list) {
        if (entry.amount < lowest.amount) {
            lowest = entry;
        }
    }
    const text = document.createElement('div');
    text.style.whiteSpace = 'pre-line';
    text.textContent = 'Now: ' + price.shown + '\nLowest you saw: ' + lowest.shown + ' on ' + lowest.day + '\nPrices saved: ' + list.length;
    panel({ id: 'price', title: 'Price history', body: text, position: 'bottom-right', width: 260 });
}`;

const WORDS_CODE = String.raw`const box = document.createElement('input');
box.value = GM_getValue('words', '');
box.placeholder = 'Words to learn, with commas';
box.setAttribute('aria-label', 'Words to learn');
box.style.cssText = 'box-sizing:border-box;width:100%;padding:8px;font:inherit;border:1px solid #8886;border-radius:8px;background:transparent;color:inherit';
const count = document.createElement('div');
count.style.marginTop = '8px';

/*
 * mark() — highlight every word of the list in the page's text. The page itself is not changed.
 */
function mark() {
    const words = [];
    for (const word of box.value.split(',')) {
        if (word.trim()) {
            words.push(word.trim().replace(/[.*+?^$()|[\]\\{}]/g, '\\$&'));
        }
    }
    CSS.highlights.delete('moss-words');
    if (words.length === 0) {
        count.textContent = '';
        return;
    }
    const pattern = new RegExp('(?<![\\p{L}\\p{N}])(?:' + words.join('|') + ')(?![\\p{L}\\p{N}])', 'giu');
    const found = new Highlight();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
        for (const match of walker.currentNode.data.matchAll(pattern)) {
            const range = new Range();
            range.setStart(walker.currentNode, match.index);
            range.setEnd(walker.currentNode, match.index + match[0].length);
            found.add(range);
        }
    }
    CSS.highlights.set('moss-words', found);
    count.textContent = found.size + ' found on this page';
}

const body = document.createElement('div');
body.append(box, count);
box.addEventListener('input', function () {
    GM_setValue('words', box.value);
    mark();
});
box.addEventListener('keydown', function (event) { event.stopPropagation(); });
panel({ id: 'words', title: 'Word highlighter', body: body, position: 'bottom-right', width: 280 });
mark();`;

const CALM_CSS = `/* The endless suggestions. Search, subscriptions and the video itself stay. */
ytd-browse[page-subtype="home"] ytd-rich-grid-renderer,
ytd-watch-next-secondary-results-renderer,
ytd-reel-shelf-renderer,
ytd-rich-section-renderer:has(ytd-rich-shelf-renderer[is-shorts]),
ytd-guide-entry-renderer:has(a[title="Shorts"]),
ytd-mini-guide-entry-renderer[aria-label="Shorts"] {
    display: none !important;
}`;

const STYLE_CODE = String.raw`const text = document.createElement('div');
text.style.whiteSpace = 'pre-line';
text.textContent = 'Choose Pick, then click any part of the page.';
let picking = false;
let marked = null;

/*
 * unmark() — take the outline off again
 */
function unmark() {
    if (marked !== null) {
        marked.style.outline = marked.dataset.oldOutline || '';
        delete marked.dataset.oldOutline;
        marked = null;
    }
}

document.addEventListener('mouseover', function (event) {
    if (picking && event.target instanceof HTMLElement && event.target !== tool.el.getRootNode().host) {
        unmark();
        marked = event.target;
        marked.dataset.oldOutline = marked.style.outline;
        marked.style.outline = '2px solid #f0a020';
    }
}, true);

document.addEventListener('click', function (event) {
    if (!picking || marked === null || event.target !== marked) {
        return;
    }
    // The click belongs to the tool, so links and buttons stay quiet.
    event.preventDefault();
    event.stopPropagation();
    picking = false;
    unmark();
    const look = getComputedStyle(event.target);
    const size = event.target.getBoundingClientRect();
    text.textContent = event.target.tagName.toLowerCase() + '  ' + Math.round(size.width) + ' x ' + Math.round(size.height) +
        '\nText: ' + look.color + '\nBackground: ' + look.backgroundColor +
        '\nFont: ' + look.fontSize + ' ' + look.fontWeight + ' ' + look.fontFamily.split(',')[0] +
        '\nPadding: ' + look.padding + '\nMargin: ' + look.margin;
}, true);

const tool = panel({
    id: 'styles', title: 'Style inspector', body: text, position: 'bottom-right', width: 300,
    actions: [
        { label: 'Copy', on_click: function () { GM_setClipboard(text.textContent); } },
        { label: 'Pick', on_click: function () { picking = true; }, variant: 'primary' },
    ],
});`;

const PANEL = ['moss/ui/panel as panel'];

export const DAILY_RECIPES = {
    page_notes: {
        title: 'Notes on any page', note: 'A note that stays with its page', icon: 'note', category: 'Workflow & Planning',
        website: { name: 'Page notes', description: 'Keeps a private note for each page', sites: ['all websites'], uses: PANEL, code: NOTES_CODE },
    },
    price_watch: {
        title: 'Price history for a shop', note: 'Remembers the lowest price you saw', icon: 'count', category: 'Shopping',
        website: { name: 'Price history', description: 'Remembers the prices of products you look at', sites: [], uses: PANEL, code: PRICE_CODE },
    },
    video_speed: {
        title: 'Video speed', note: 'Faster or slower on any website', icon: 'clock', category: 'Entertainment',
        website: { name: 'Video speed', description: 'Changes the speed of any video', sites: ['all websites'], uses: PANEL, code: SPEED_CODE },
    },
    easy_read: {
        title: 'Easier reading', note: 'Larger text and more space', icon: 'read', category: 'Accessibility',
        website: { name: 'Easier reading', description: 'Makes text larger and gives it more space', sites: [], early: true, css: READ_CSS, code: 'GM_addStyle(css);' },
    },
    quick_replies: {
        title: 'Quick replies', note: 'Type ;ty and get the whole sentence', icon: 'mail', category: 'Communication',
        website: { name: 'Quick replies', description: 'Turns short codes into full sentences while you type', sites: ['all websites'], code: REPLIES_CODE },
    },
    word_list: {
        title: 'Highlight words to learn', note: 'Marks your word list on a page', icon: 'highlight', category: 'Education',
        website: { name: 'Word highlighter', description: 'Highlights the words you are learning', sites: ['all websites'], uses: PANEL, code: WORDS_CODE },
    },
    calm_video: {
        title: 'YouTube without the feed', note: 'Hides suggestions and Shorts', icon: 'hide', category: 'Well-being',
        website: { name: 'Calm YouTube', description: 'Hides suggestions and Shorts on YouTube', sites: ['youtube.com'], early: true, css: CALM_CSS, code: 'GM_addStyle(css);' },
    },
    style_inspector: {
        title: 'Inspect fonts and colors', note: 'Click any part to see its style', icon: 'code', category: 'Developer Tools',
        website: { name: 'Style inspector', description: 'Shows the font, colors and size of any part of a page', sites: ['all websites'], uses: PANEL, code: STYLE_CODE },
    },
};
