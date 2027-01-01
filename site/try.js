'use strict';
/*
 * The demo at the top of the website. The visitor changes a made-up newspaper, and can take
 * the same changes home as a real extension. Everything happens in this page.
 */
import { app_icon, icon_url } from './lib/app_icon.js';
import { png_icons } from './lib/icon_png.js';
import { RECIPES } from './lib/site-recipes.js';
import { zip } from './lib/zip.js';

const CHANGES = [
    { id: 'dark', label: 'Dark mode', css: RECIPES.dark_site.website.css },
    { id: 'ads', label: 'No ads', css: RECIPES.hide_parts.website.css },
    { id: 'big', label: 'Bigger text', css: '/* Everything a fifth larger. */\nbody {\n    zoom: 1.2;\n}' },
    { id: 'read', label: 'Easy reading', css: '/* A book typeface with room between the lines. */\np, li {\n    font-family: Georgia, serif !important;\n    line-height: 1.8 !important;\n}' },
];

// Ready-made extensions shown further down, with the creature each one gets.
const IDEAS = ['dark_site', 'hide_parts', 'page_notes', 'price_watch', 'video_speed', 'easy_read', 'quick_replies', 'word_list'];
// How far the moss reaches over the demo with 0, 1, 2, 3 or 4 changes.
const GROWN = [34, 58, 78, 96, 116];

const page = document.querySelector('#page');
const power = document.querySelector('#power');
const where = document.querySelector('#where');
const button = document.querySelector('#export button');
const face = document.querySelector('#face');
const told = document.querySelector('#told');
const chosen = new Set();
let on = false;
let hop = null;

/*
 * chosen_css() -> the style sheet of everything that is picked
 */
function chosen_css() {
    const parts = [];
    for (const change of CHANGES) {
        if (chosen.has(change.id)) {
            parts.push(change.css);
        }
    }
    return parts.join('\n\n') + '\n';
}

/*
 * seed() -> what the creature on the icon is drawn from
 */
function seed() {
    return 'moss ' + [...chosen].sort().join(' ');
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
        style.textContent = on ? chosen_css() : '';
    }
    document.querySelector('#cover').style.setProperty('--grow', (on ? GROWN[chosen.size] : GROWN[0]) + '%');
    power.disabled = button.disabled = chosen.size === 0;
    power.setAttribute('aria-checked', String(on));
    face.src = icon_url(app_icon(seed()));
    show_yours();
}

/*
 * show_yours() -> the place kept on the shelf: empty, or the creature of what was made here
 */
function show_yours() {
    const yours = document.querySelector('#yours');
    if (chosen.size === 0) {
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
 * pick(control, change) -> add or take away one change
 */
function pick(control, change) {
    if (!chosen.delete(change.id)) {
        chosen.add(change.id);
    }
    control.setAttribute('aria-pressed', String(chosen.has(change.id)));
    on = chosen.size > 0;
    told.textContent = on ? 'Turn it off and on to compare. Then take it home.' : 'Pick a change to start.';
    show();
    if (on) {
        let_go(5);
        cheer();
    }
    face.classList.remove('pop');
    void face.offsetWidth; // restarts the animation
    face.classList.add('pop');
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
 * site_name(text) -> 'wikipedia.org' from whatever address was typed, or '' when it is none
 */
function site_name(text) {
    try {
        const host = new URL(text.includes('://') ? text : 'https://' + text).hostname.replace(/^www\./, '');
        return /^([a-z0-9-]+\.)+[a-z0-9-]*[a-z][a-z0-9-]*$/.test(host) ? host : '';
    } catch {
        return '';
    }
}

/*
 * take_home(site) -> download the changes as an extension for that site
 */
async function take_home(site) {
    const labels = [];
    for (const change of CHANGES) {
        if (chosen.has(change.id)) {
            labels.push(change.label);
        }
    }
    const icons = await png_icons(seed(), '');
    const names = {};
    const files = [];
    for (const size of Object.keys(icons)) {
        names[size] = 'icon' + size + '.png';
        files.push({ path: names[size], content: icons[size] });
    }
    const manifest = {
        manifest_version: 3, name: (labels.length === 1 ? labels[0] : 'My changes') + ' for ' + site, version: '1.0',
        description: labels.join(', ') + '. Made on the Moss website.', icons: names,
        content_scripts: [{ matches: ['*://*.' + site + '/*'], css: ['change.css'], run_at: 'document_start' }],
    };
    files.unshift({ path: 'manifest.json', content: JSON.stringify(manifest, null, 4) + '\n' }, { path: 'change.css', content: chosen_css() });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([zip(files)], { type: 'application/zip' }));
    link.download = site.replaceAll('.', '-') + '-extension.zip';
    link.click();
    setTimeout(function () { URL.revokeObjectURL(link.href); }, 10000);
    return link.download;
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
power.addEventListener('click', function () {
    on = !on;
    show();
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

document.querySelector('#export').addEventListener('submit', async function (event) {
    event.preventDefault();
    const site = site_name(where.value.trim().toLowerCase());
    if (site === '') {
        told.textContent = 'Type a website, like wikipedia.org.';
        where.focus();
        return;
    }
    const name = await take_home(site);
    let_go(14);
    cheer();
    document.querySelector('#next').hidden = false;
    told.textContent = 'Saved as ' + name + '. To use it, open ' + document.querySelector('#address').textContent + ', turn on Developer mode and drag the file there.';
});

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
    const box = pupils.ownerSVGElement.getBoundingClientRect();
    const x = event.clientX - box.x - box.width / 2;
    const y = event.clientY - box.y - box.height / 2;
    const far = Math.max(60, Math.hypot(x, y));
    pupils.style.transform = 'translate(' + x / far * 10 + 'px, ' + y / far * 13 + 'px)';
}, { passive: true });
