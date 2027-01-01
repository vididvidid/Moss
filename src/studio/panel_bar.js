'use strict';
/*
 * All of Moss inside Chrome's side panel: the bar at the bottom that goes from the website's own
 * page to Extensions, Discover, Settings and the Guide, as in a phone app.
 *
 * A page opened with ?tab=<number> is in the side panel of that tab. sessionStorage remembers it
 * for the pages opened from there: it belongs to this panel only, not to Moss in other tabs.
 */
import { glyph } from '../lib/glyphs.js';
import { parse_meta, url_matches } from '../lib/meta.js';
import { load_scripts } from '../lib/store.js';
import { h } from '../workspace/common.js';
import { new_page } from './side_panel.js';

const TAB_KEY = 'moss_panel_tab';
const SITE_KEY = 'moss_panel_site'; // the extension last shown beside the website

const PLACES = [
    { id: 'site', label: 'This site', icon: 'globe' },
    { id: 'library', label: 'Extensions', icon: 'blocks' },
    { id: 'discover', label: 'Discover', icon: 'search' },
    { id: 'settings', label: 'Settings', icon: 'gear' },
    { id: 'guide', label: 'Guide', icon: 'read' },
];

const PARAMS = new URLSearchParams(location.search);
if (Number(PARAMS.get('tab'))) {
    sessionStorage.setItem(TAB_KEY, PARAMS.get('tab'));
}

// The website's tab when this page is in its side panel, otherwise 0.
export const PANEL_TAB = Number(sessionStorage.getItem(TAB_KEY)) || 0;

/*
 * edit_page(item) -> where an extension of the list is edited, from src/. In the side panel, one
 * that works on websites opens beside the website; anything else gets all of Studio there.
 */
export function edit_page(item) {
    if (PANEL_TAB === 0 || item.app !== null || item.script === null || parse_meta(item.script.code).meta.sandbox === 'extension') {
        return item.href;
    }
    return item.href + '&tab=' + PANEL_TAB;
}

/*
 * open_new() — the New screen for the website in the tab
 */
export async function open_new() {
    const tab = await chrome.tabs.get(PANEL_TAB);
    const page = new_page(tab.url || '');
    location.href = '../studio/' + page.address + (page.site === '' ? '' : '&tab=' + PANEL_TAB);
}

/*
 * open_site() — the extension last shown beside this website, or the New screen for it
 */
async function open_site() {
    const script = (await load_scripts())[sessionStorage.getItem(SITE_KEY)];
    const tab = await chrome.tabs.get(PANEL_TAB);
    if (script !== undefined && url_matches(parse_meta(script.code).meta, tab.url || '')) {
        location.href = '../studio/script.html?id=' + encodeURIComponent(script.id) + '&tab=' + PANEL_TAB;
        return;
    }
    await open_new();
}

/*
 * here() -> which place of the bar is open
 */
function here() {
    if (!location.pathname.includes('/dashboard/')) {
        return PARAMS.has('tab') ? 'site' : 'library';
    }
    const name = location.hash.slice(1).split('/')[0];
    return ['discover', 'settings', 'guide'].includes(name) ? name : 'library';
}

/*
 * install_panel_bar() — show the bar when this page is in the side panel
 */
export function install_panel_bar() {
    if (PANEL_TAB === 0) {
        return;
    }
    const bar = h('nav', { id: 'panel-bar', 'aria-label': 'Moss' });
    for (const place of PLACES) {
        const link = h('a', { href: '../dashboard/index.html' + (place.id === 'library' ? '#' : '#' + place.id), 'data-place': place.id },
            glyph(place.icon), h('span', null, place.label));
        if (place.id === 'site') {
            link.addEventListener('click', function (event) {
                event.preventDefault();
                if (here() !== 'site') {
                    void open_site();
                }
            });
        }
        bar.append(link);
    }

    /*
     * mark() — show which place is open
     */
    function mark() {
        for (const link of bar.children) {
            if (link.dataset.place === here()) {
                link.setAttribute('aria-current', 'page');
            } else {
                link.removeAttribute('aria-current');
            }
        }
    }

    window.addEventListener('hashchange', mark);
    window.addEventListener('beforeunload', function (event) {
        if (document.querySelector('.is-building') !== null) {
            event.preventDefault(); // the AI is still writing, and leaving would lose its answer
        }
    });
    document.body.classList.add('in-panel');
    document.body.append(bar);
    mark();
}

/*
 * remember_site(id) — the extension that This site goes back to
 */
export function remember_site(id) {
    sessionStorage.setItem(SITE_KEY, id);
}
