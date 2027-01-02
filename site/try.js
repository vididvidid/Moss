'use strict';
/*
 * The demo at the top of the website. The visitor changes a made-up newspaper, compares it with the
 * original, and can take the same changes home as a real extension for one website. Before any file
 * is made, the exact access is shown (candidate.js). Everything happens in this page.
 */
import { chosen_css, file_name, files_of, make_candidate, mark_of, matches_in } from './candidate.js';
import { app_icon, icon_url } from './lib/app_icon.js';
import { png_icons } from './lib/icon_png.js';
import { SIZES } from './lib/reading_preset.js';
import { RECIPES } from './lib/site-recipes.js';
import { zip } from './lib/zip.js';
import { tell } from './outcomes.js';

const CHANGES = [
    { id: 'dark', label: 'Dark mode', says: 'Turns light pages dark', css: RECIPES.dark_site.website.css },
    { id: 'ads', label: 'Hide banners', says: 'Hides parts whose names say they are advertisements. It is not an ad blocker', css: RECIPES.hide_parts.website.css },
    { id: 'big', label: 'Zoom page', says: 'Makes the whole page a fifth larger', css: '/* Everything a fifth larger. */\nbody {\n    zoom: 1.2;\n}' },
    { id: 'read', label: 'Book font', says: 'Uses a book typeface with room between the lines', css: '/* A book typeface with room between the lines. */\np, li {\n    font-family: Georgia, serif !important;\n    line-height: 1.8 !important;\n}' },
];
// Only for the newspaper: without its banners the side is empty, so the article gets that room.
const NO_SIDE = 'main { grid-template-columns: minmax(0, 1fr) !important; }\naside { display: none !important; }\n';

// Ready-made extensions shown further down, with the creature each one gets.
const IDEAS = ['dark_site', 'hide_parts', 'page_notes', 'price_watch', 'video_speed', 'easy_read', 'quick_replies', 'word_list'];
// How far the moss reaches over the demo with 0, 1, 2, 3 or 4 changes and more.
const GROWN = [34, 58, 78, 96, 116];

const page = document.querySelector('#page');
const where = document.querySelector('#where');
const ask = document.querySelector('#export button');
const face = document.querySelector('#face');
const told = document.querySelector('#told');
const review = document.querySelector('#review');
const make = document.querySelector('#make');
const chosen = new Set();
let size = 0;           // of the article text in pixels; 0 leaves it alone
let on = false;         // the changed newspaper is showing, not the original
let approved = null;    // the candidate under review
let made = 0;           // how many zips were made here
let hop = null;

/*
 * choices() -> what is picked, in the order of the buttons
 */
function choices() {
    const parts = [];
    for (const change of CHANGES) {
        if (chosen.has(change.id)) {
            parts.push(change);
        }
    }
    return { parts, size };
}

/*
 * picked() -> how many changes there are
 */
function picked() {
    return chosen.size + (size === 0 ? 0 : 1);
}

/*
 * seed() -> what the creature on the icon is drawn from
 */
function seed() {
    return 'moss ' + [...chosen].sort().join(' ') + (size === 0 ? '' : ' text ' + size);
}

/*
 * show() -> bring the newspaper and the controls in line with the choices
 */
function show() {
    const inside = page.contentDocument;
    if (inside && inside.head) {
        let style = inside.querySelector('#change');
        if (!style) {
            style = inside.createElement('style');
            style.id = 'change';
            inside.head.append(style);
        }
        style.textContent = on ? chosen_css(choices()) + (chosen.has('ads') ? NO_SIDE : '') : '';
        const article = inside.querySelector('main > article');
        if (article !== null) {
            article.toggleAttribute('data-moss-article', on && size !== 0);
        }
    }
    document.querySelector('#cover').style.setProperty('--grow', GROWN[on ? Math.min(picked(), GROWN.length - 1) : 0] + '%');
    for (const button of document.querySelectorAll('#view button')) {
        button.setAttribute('aria-pressed', String((button.dataset.view === 'changed') === on));
        button.disabled = button.dataset.view === 'changed' && picked() === 0;
    }
    document.querySelector('#reset').disabled = picked() === 0;
    ask.disabled = !on;
    face.src = icon_url(app_icon(seed()));
    show_yours();
}

/*
 * show_yours() -> the place kept on the shelf: empty, or the creature of what was made here
 */
function show_yours() {
    const yours = document.querySelector('#yours');
    if (picked() === 0) {
        yours.replaceChildren('Yours');
        return;
    }
    const icon = document.createElement('img');
    icon.src = face.src;
    icon.alt = 'The extension you made';
    yours.replaceChildren(icon);
}

/*
 * cheer() -> the creature on the panel bounces, from wherever it is now
 */
function cheer() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return;
    }
    if (hop !== null) {
        hop.cancel();
    }
    hop = document.querySelector('.moss').animate([
        { transform: 'scale(1)' }, { transform: 'scale(1.06, 0.88)', offset: 0.25 },
        { transform: 'scale(0.97, 1.08)', offset: 0.55 }, { transform: 'scale(1)' },
    ], { duration: 420, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
}

/*
 * changed() -> a choice was made: show the changed newspaper, or the original when none is left
 */
function changed() {
    on = picked() > 0;
    told.textContent = on ? 'You see the changed page. Press Original to compare.' : 'You see the original page. Pick a change to start.';
    show();
    if (on) {
        tell('change_shown');
        let_go(5);
        cheer();
    }
    face.classList.remove('pop');
    void face.offsetWidth; // restarts the animation
    face.classList.add('pop');
}

/*
 * pick(control, change) -> add or take away one change
 */
function pick(control, change) {
    if (!chosen.delete(change.id)) {
        chosen.add(change.id);
    }
    control.setAttribute('aria-pressed', String(chosen.has(change.id)));
    changed();
}

/*
 * show_text() — scroll the newspaper to its text when that is out of view, as on a phone. Only the
 * newspaper moves, not the website around it.
 */
function show_text() {
    const inside = page.contentDocument;
    const text = inside && inside.querySelector('article p');
    if (text && text.getBoundingClientRect().top + 60 > page.clientHeight) {
        inside.scrollingElement.scrollTop += text.getBoundingClientRect().top - 40;
    }
}

/*
 * look_at(next) -> show the changed newspaper or the original. What is picked stays picked.
 */
function look_at(next) {
    on = next && picked() > 0;
    told.textContent = on ? 'You see the changed page.' : 'You see the original page. Your choices are kept.';
    show();
}

/*
 * reset() -> no changes, as at the start
 */
function reset() {
    chosen.clear();
    size = 0;
    for (const control of document.querySelectorAll('#changes button')) {
        control.setAttribute('aria-pressed', 'false');
    }
    document.querySelector('#sizes input[value="0"]').checked = true;
    on = false;
    show();
    told.textContent = 'Everything is back to the original.';
    document.querySelector('#changes button').focus(); // Reset itself is off now
}

/*
 * let_go(count) -> spores that rise from the moss
 */
function let_go(count) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return;
    }
    const cover = document.querySelector('#cover');
    for (let i = 0; i < count; i++) {
        const spore = document.createElement('i');
        spore.className = 'spore';
        spore.style.left = Math.random() * cover.offsetWidth * 0.8 + 'px';
        spore.style.top = '-12px';
        spore.style.setProperty('--x', Math.random() * 90 - 30 + 'px');
        spore.style.setProperty('--y', -20 - Math.random() * 55 + 'px');
        spore.style.setProperty('--time', 1.6 + Math.random() * 1.8 + 's');
        spore.addEventListener('animationend', function () { spore.remove(); });
        cover.parentElement.append(spore);
    }
}

/*
 * list(place, lines) -> fill a list with one item for each line
 */
function list(place, lines) {
    const items = [];
    for (const line of lines) {
        const item = document.createElement('li');
        item.textContent = line;
        items.push(item);
    }
    document.querySelector(place).replaceChildren(...items);
}

/*
 * open_review() -> show exactly what would be made. Nothing is made yet.
 */
function open_review() {
    const { candidate, problem } = make_candidate(where.value, choices());
    if (!on || candidate === null) {
        told.textContent = on ? problem : 'Press Changed first, so that you see what you take home.';
        tell('choice_invalid');
        where.focus();
        return;
    }
    approved = candidate;
    list('#review-says', candidate.says);
    list('#review-where', matches_in(candidate.manifest));
    document.querySelector('#review-host').textContent = 'That is every page of ' + candidate.host + ', on any port. It does not run on http pages or under any other name, with or without www.';
    document.querySelector('#review-problem').textContent = '';
    make.disabled = false;
    review.showModal();
    tell('review_shown');
}

/*
 * create() -> make the zip from the very candidate that was reviewed
 */
async function create() {
    const problem = document.querySelector('#review-problem');
    const candidate = approved;
    if (candidate === null || !on || candidate.mark !== mark_of(where.value, choices())) {
        approved = null;
        make.disabled = true;
        problem.textContent = 'Your choices changed. Cancel, then review them again.';
        return;
    }
    make.disabled = true;
    try {
        const files = files_of(candidate, await png_icons(seed(), ''));
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([zip(files)], { type: 'application/zip' }));
        link.download = file_name(candidate.host, made + 1);
        link.click();
        made++;
        setTimeout(function () { URL.revokeObjectURL(link.href); }, 10000);
        approved = null;
        review.close('made');
        told.textContent = 'Project files created in ' + link.download + '. Chrome has not installed them. To install, open ' +
            document.querySelector('#address').textContent + ', turn on Developer mode and drag the file there. To undo, press Remove there.';
        let_go(14);
        cheer();
        document.querySelector('#next').hidden = false;
        tell('files_created');
    } catch {
        problem.textContent = 'The files could not be made. Nothing was saved. Try again.';
        make.disabled = false;
        tell('files_failed');
    }
}

for (const change of CHANGES) {
    const control = document.createElement('button');
    control.type = 'button';
    control.textContent = change.label;
    control.dataset.change = change.id;
    control.setAttribute('aria-pressed', 'false');
    control.addEventListener('click', function () { pick(control, change); });
    document.querySelector('#changes').append(control);
}
for (const pixels of [0, ...SIZES]) {
    const label = document.createElement('label');
    const choice = document.createElement('input');
    choice.type = 'radio';
    choice.name = 'size';
    choice.value = String(pixels);
    choice.checked = pixels === 0;
    choice.addEventListener('change', function () {
        size = pixels;
        changed();
        show_text();
    });
    label.append(choice, pixels === 0 ? 'As it is' : String(pixels));
    document.querySelector('#sizes').append(label);
}
document.querySelector('#view').addEventListener('click', function (event) {
    const button = event.target.closest('button');
    if (button !== null) {
        look_at(button.dataset.view === 'changed');
    }
});
document.querySelector('#reset').addEventListener('click', reset);
document.querySelector('#export').addEventListener('submit', function (event) {
    event.preventDefault();
    open_review();
});
make.addEventListener('click', create);
document.querySelector('#review-cancel').addEventListener('click', function () { review.close(''); });
review.addEventListener('close', function () {
    if (review.returnValue !== 'made') {
        told.textContent = 'Nothing was made.';
        tell('review_canceled');
    }
    review.returnValue = '';
    approved = null;
    ask.focus();
});

// The shelf at the end: some of the ready-made ones around a place for the visitor's own.
for (const id of ['dark_site', 'hide_parts', 'page_notes', '', 'price_watch', 'video_speed', 'easy_read']) {
    const item = document.createElement('li');
    if (id === '') {
        const link = document.createElement('a');
        link.id = 'yours';
        link.href = '#try';
        item.append(link);
    } else {
        const icon = document.createElement('img');
        icon.src = icon_url(app_icon(id));
        icon.alt = '';
        item.append(icon);
    }
    document.querySelector('#shelf').append(item);
}
page.addEventListener('load', show);
show();

for (const id of IDEAS) {
    const item = document.createElement('li');
    const icon = document.createElement('img');
    const title = document.createElement('b');
    const note = document.createElement('span');
    icon.src = icon_url(app_icon(id));
    icon.alt = '';
    title.textContent = RECIPES[id].title;
    note.textContent = RECIPES[id].note;
    item.append(icon, title, note);
    document.querySelector('#gallery').append(item);
}

const pupils = document.querySelector('#pupils');
addEventListener('pointermove', function (event) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return;
    }
    const box = pupils.ownerSVGElement.getBoundingClientRect();
    const x = event.clientX - box.x - box.width / 2;
    const y = event.clientY - box.y - box.height / 2;
    const far = Math.max(60, Math.hypot(x, y));
    pupils.style.transform = 'translate(' + x / far * 10 + 'px, ' + y / far * 13 + 'px)';
}, { passive: true });
