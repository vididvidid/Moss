'use strict';

import { install_ambient } from '../lib/ambient.js';
import { app_icon, icon_url } from '../lib/app_icon.js';
import { glyph, mount_wordmark } from '../lib/glyphs.js';
import { init_theme } from '../lib/theme.js';
import { install_watch } from '../lib/watch.js';
import { request_permissions_for } from '../lib/permissions.js';
import { resolve_settings } from '../lib/settings.js';
import * as store from '../lib/store.js';
import { start_new } from '../studio/side_panel.js';
import { arrange, inventory, page_slice, site_recipe } from './library.js';

install_watch();

const screen_area = document.getElementById('screen');
const notice = document.getElementById('notice');
const page_status = document.getElementById('page-status');
const pause = document.getElementById('pause');
const position_key = 'launcher_position';
let tab;
let site_url;
let settings;
let enabled;
let state;
let library;
let view = 'site';
let page = 0;
let folder = '';
let query = '';
let prior = '';
let reload_needed = false;

/*
 * element(tag, style, label) -> local element with literal text
 */
function element(tag, style, label = '') {
    const node = document.createElement(tag);
    node.className = style;
    node.textContent = label;
    return node;
}

/*
 * control(label, style, run) -> a button with a single in-flight action
 */
function control(label, style, run) {
    const item = element('button', style, label);
    item.addEventListener('click', async function () {
        if (item.ariaBusy === 'true') {
            return;
        }
        item.ariaBusy = 'true';
        try {
            await run();
        } catch (error) {
            status(error.message);
        } finally {
            item.ariaBusy = 'false';
        }
    });
    return item;
}

/*
 * open_page(path) — open a persistent workspace
 */
async function open_page(path) {
    await chrome.tabs.create({ url: chrome.runtime.getURL('src/' + path) });
    window.close();
}

/*
 * current_tab() -> the original tab if the document is still current
 */
async function current_tab() {
    const [current] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !current || tab.id !== current.id || current.url !== tab.url) {
        await chrome.storage.session.set({ launcher_issue: 'stale_tab' });
        throw new Error('The tab changed. Reopen Moss on the page you want.');
    }
    return current;
}

/*
 * reload() — wait for registration and reload the intended page only
 */
async function reload() {
    const reply = await chrome.runtime.sendMessage({ type: 'sync.wait' });
    if (!reply || !reply.ok) {
        throw new Error('Changes saved. Reopen Moss and reload this tab.');
    }
    const target = await current_tab();
    await chrome.tabs.reload(target.id);
    window.close();
}

/*
 * status(message) — keep the next recovery step visible
 */
function status(message = '') {
    notice.replaceChildren();
    if (message) {
        notice.append(message);
    } else if (!enabled) {
        notice.append('All extensions are paused.');
    } else if (reload_needed) {
        notice.append('Changes saved.', control('Reload this tab', '', reload));
    } else if (state.user_scripts === false && view === 'site' && library.order.length) {
        notice.append('Page tools need Allow User Scripts.', control('Open settings', '', async function () {
            await chrome.tabs.create({ url: 'chrome://extensions/?id=' + chrome.runtime.id });
        }));
    }
    notice.hidden = !notice.childNodes.length;
}

/*
 * problem(entry) -> first registration or runtime issue
 */
function problem(entry) {
    const sync = state.sync_status && state.sync_status.errors;
    const errors = state.script_errors && state.script_errors[entry.id];
    return (sync && sync[entry.id]) || (errors && errors.length && errors[0].message) || '';
}

/*
 * icon(entry, badge) -> local symbol, embedded icon or initial
 */
function icon(entry, badge = false) {
    const box = element('span', 'icon');
    box.setAttribute('aria-hidden', 'true');
    let tone = 0;
    for (const letter of entry.name) {
        tone = (tone * 31 + letter.codePointAt(0)) % 4;
    }
    box.dataset.tone = tone;
    box.append(entry.symbol ? glyph(entry.symbol) : Array.from(entry.name)[0].toUpperCase());
    if (entry.meta) {
        const image = element('img', '');
        image.alt = '';
        image.addEventListener('error', function () { image.remove(); });
        image.src = /^data:image\/(png|gif|webp|jpeg);base64,/i.test(entry.meta.icon) ? entry.meta.icon : icon_url(app_icon(entry.id));
        box.append(image);
    }
    if (badge && problem(entry)) {
        box.append(element('i', 'problem', '!'));
    }
    return box;
}

/*
 * line(name, symbol, subtitle, run) -> labelled navigation row
 */
function line(name, symbol, subtitle, run) {
    const button = control('', 'line', run);
    const label = element('span', '', name);
    if (subtitle) {
        label.append(element('small', '', subtitle));
    }
    button.append(icon({ name, symbol }), label, glyph('next'));
    return button;
}

/*
 * restore() — return to the originating button, folder or search results
 */
function restore() {
    render();
    const target = document.getElementById(prior) || document.querySelector('nav [aria-pressed=true]');
    target.focus();
}

/*
 * back(run) — replace the current screen with a subpage
 */
function back(run = restore) {
    const button = control('Back', 'back', run);
    button.prepend(glyph('previous'));
    screen_area.replaceChildren(button);
    button.focus();
}

/*
 * update_library(pins) — persist local choices without writing to user scripts
 */
async function update_library(pins) {
    const stored = await store.load_scripts();
    const reply = await chrome.runtime.sendMessage({ type: 'menu.list', tab_id: tab ? tab.id : -1 });
    const entries = inventory(stored, settings, site_url, reply && reply.ok ? reply.value : []);
    const saved = (await chrome.storage.local.get('launcher')).launcher || {};
    library = arrange(entries, { order: saved.order, pins: pins || saved.pins }, settings['popup.hide_disabled']);
    const next = { pins: library.pins, order: library.order };
    if (JSON.stringify(saved) !== JSON.stringify(next)) {
        await chrome.storage.local.set({ launcher: next });
    }
}

/*
 * pin(entry) — offer a deliberate replacement when all three slots are taken
 */
async function pin(entry) {
    const pins = library.pins.slice();
    const index = pins.indexOf(entry.id);
    if (index >= 0) {
        pins.splice(index, 1);
    } else if (pins.length < 3) {
        pins.push(entry.id);
    } else {
        back(function () { detail(entry); });
        screen_area.append(element('h1', '', 'Replace a favorite'), element('p', '', 'Choose a shortcut to replace. Both tools stay installed.'));
        for (const id of pins) {
            const old = library.lookup.get(id);
            screen_area.append(line(old.name, old.symbol, '', async function () {
                pins[pins.indexOf(id)] = entry.id;
                await update_library(pins);
                restore();
            }));
        }
        return;
    }
    await update_library(pins);
    restore();
}

/*
 * toggle(entry) — enable or disable a script, preserving per-user reload behavior
 */
async function toggle(entry) {
    const on = !entry.script.enabled;
    if (on && (await request_permissions_for(entry.script.code)).length) {
        await chrome.storage.session.set({ launcher_issue: 'permission_declined' });
        status('Access declined. This tool is still off.');
        return;
    }
    const updated = await store.patch_script(entry.id, { enabled: on });
    if (!updated) {
        throw new Error('This tool was removed. Reopen Moss.');
    }
    if (entry.here && entry.mode !== 'extension' && settings['popup.on_toggle'] !== 'nothing') {
        reload_needed = true;
        if (settings['popup.on_toggle'] === 'reload') {
            await reload();
            return;
        }
    }
    await update_library();
    restore();
}

/*
 * run_action(item) — route an explicit command to the original live connection
 */
async function run_action(item) {
    const script = (await store.load_scripts())[item.script_id];
    if (!script || !script.enabled || !(await store.load_moss_enabled())) {
        throw new Error('This tool is off. Reopen Moss to check its status.');
    }
    const active = await current_tab();
    const result = await chrome.runtime.sendMessage({
        type: 'menu.run', conn: item.conn, id: item.id, tab_id: active.id, script_id: item.script_id, caption: item.caption,
    });
    if (!result || !result.ok || !result.value) {
        await chrome.storage.session.set({ launcher_issue: 'unavailable_command' });
        throw new Error('This command is no longer available. Reopen Moss.');
    }
    window.close();
}

/*
 * detail(entry) — inspection never enables a script or executes its commands
 */
function detail(entry) {
    back();
    const heading = element('div', 'heading');
    const text = element('div', '');
    let info = entry.here ? entry.folder : 'Unavailable on this page';
    if (entry.match === 'excluded') {
        info = 'Excluded by a site rule. Change it in Studio.';
    } else if (!entry.script.enabled) {
        info = 'This tool is off.';
    } else if (!enabled) {
        info = 'Moss is paused. Resume all to use this tool.';
    } else if (entry.mode !== 'extension' && state.user_scripts === false) {
        info = 'Allow User Scripts in Chrome to use this tool.';
    }
    if (entry.duplicate) {
        info += ' · ' + entry.id;
    }
    text.append(element('h1', '', entry.name), element('p', '', info));
    heading.append(icon(entry), text);
    screen_area.append(heading);
    if (entry.meta.description) {
        screen_area.append(element('p', '', entry.meta.description));
    }
    if (problem(entry)) {
        screen_area.append(element('p', '', String(problem(entry)).split('\n')[0]));
        if ((state.script_errors || {})[entry.id]) {
            screen_area.append(control('Dismiss runtime error', '', async function () {
                await chrome.runtime.sendMessage({ type: 'errors.clear', id: entry.id });
                delete state.script_errors[entry.id];
                detail(entry);
            }));
        }
    }
    if (entry.here && enabled && entry.script.enabled) {
        for (const action of entry.actions) {
            screen_area.append(control(action.caption, 'btn', function () { return run_action(action); }));
        }
    }
    const on = entry.script.enabled;
    if (entry.here && entry.mode !== 'extension' && settings['popup.on_toggle'] === 'reload') {
        screen_area.append(element('p', '', 'Switching this tool reloads the tab.'));
    }
    const studio = entry.script.source && entry.script.source.kind === 'studio' ? entry.script.source : null;
    if (studio) {
        screen_area.append(
            control('Open', 'btn primary', function () {
                return open_page('studio/live.html?app=' + encodeURIComponent(studio.app_id) + (tab ? '&tab=' + tab.id : ''));
            }),
        );
    }
    screen_area.append(
        control(on ? 'Turn off' : 'Turn on', 'btn' + (on ? '' : ' primary'), function () { return toggle(entry); }),
        control(library.pins.includes(entry.id) ? 'Unpin' : 'Pin to bottom', 'btn', function () { return pin(entry); }),
        control('Edit in Studio', 'btn ghost', function () {
            return open_page(studio ? 'studio/index.html?project=' + encodeURIComponent(studio.studio_id) : 'studio/script.html?id=' + encodeURIComponent(entry.id));
        }),
    );
}

/*
 * remember_page() — retain only the most recent position for this tab and host
 */
function remember_page() {
    if (view === 'site' && tab && site_url) {
        void chrome.storage.session.set({ [position_key]: { id: tab.id, host: new URL(site_url).host, page } });
    }
}

/*
 * pager(total, redraw) -> bounded position controls
 */
function pager(total, redraw) {
    const area = element('div', 'pager');
    /*
     * jump(index) — restore focus on the active page
     */
    function jump(index) {
        page = index;
        redraw();
        const target = screen_area.querySelector('[aria-current=true]') || screen_area.querySelector('.pager button:enabled');
        target.focus();
        page_status.textContent = 'Page ' + (page + 1) + ' of ' + total;
    }
    const prev = control('', '', function () { jump(page - 1); });
    prev.ariaLabel = 'Previous page';
    prev.disabled = page === 0;
    prev.append(glyph('previous'));
    const next = control('', '', function () { jump(page + 1); });
    next.ariaLabel = 'Next page';
    next.disabled = page === total - 1;
    next.append(glyph('next'));
    area.append(prev);
    if (total <= 5) {
        for (let i = 0; i < total; i++) {
            const dot = control('', 'dot', function () { jump(i); });
            dot.ariaLabel = 'Page ' + (i + 1) + ' of ' + total;
            dot.setAttribute('aria-current', String(page === i));
            area.append(dot);
        }
    } else {
        const label = element('span', '', (page + 1) + ' of ' + total);
        area.append(label);
    }
    area.append(next);
    return area;
}

/*
 * grid(ids, dock) -> up to six tools or three favorites
 */
function grid(ids, dock = false) {
    const area = element('div', dock ? 'grid dock' : 'grid');
    area.setAttribute('role', 'group');
    area.ariaLabel = dock ? 'Favorites' : 'Extensions';
    for (const id of ids) {
        const entry = library.lookup.get(id);
        const tile = control('', 'tile', function () {
            prior = tile.id;
            detail(entry);
        });
        tile.id = 'tool-' + id;
        const label = element('span', 'caption', entry.name);
        const suffix = !entry.script.enabled ? 'Off' : (!entry.here ? 'Unavailable here' : '');
        if (suffix) {
            label.append(element('small', '', ' · ' + suffix));
        }
        tile.title = entry.name + (entry.duplicate ? ' · ' + entry.folder + ' · ' + id : '');
        tile.ariaLabel = tile.title + (suffix ? ', ' + suffix : '') + (problem(entry) ? ', needs attention' : '');
        tile.append(icon(entry, true), label);
        area.append(tile);
    }
    return area;
}

/*
 * tools_page(area, ids) — clamp the page after every search or pin change
 */
function tools_page(area, ids) {
    const slice = page_slice(ids, page);
    const total = slice.total;
    page = slice.page;
    area.replaceChildren(grid(slice.ids));
    if (total > 1) {
        area.append(pager(total, function () { tools_page(area, ids); }));
    }
    if (view === 'site') {
        remember_page();
        if (library.pins.length) {
            area.append(grid(library.pins, true));
        }
        if (!ids.length && !library.pins.length) {
            area.replaceChildren();
            area.append(element('h1', 'empty', site_url ? 'Nothing here yet' : 'Open a website'),
                element('p', '', site_url ? 'Add a tool for this site or browse your library.' : 'Page tools need an ordinary web page. Your library is still available.'),
                control(site_url ? 'Create for this site' : 'Browse extensions', 'btn primary', function () { navigate(site_url ? 'create' : 'all'); }));
        }
    } else if (!ids.length) {
        area.append(element('p', 'empty', 'No matches. Try another name or folder.'));
    }
}

/*
 * library_view() — filter the full local inventory while retaining search focus
 */
function library_view() {
    const names = [...library.folders.keys()].sort(function (a, b) { return a.localeCompare(b); });
    const results = element('div', '');
    results.id = 'results';
    if (folder) {
        back(function () {
            const index = names.indexOf(folder);
            page = Math.floor(index / 4);
            folder = '';
            render();
            const card = screen_area.querySelectorAll('.folder')[index % 4];
            if (card) {
                card.focus();
            }
        });
        screen_area.append(element('h1', '', folder), results);
        tools_page(results, library.folders.get(folder) || []);
        return;
    }
    const label = element('label', 'search');
    const input = element('input', '');
    input.type = 'search';
    input.ariaLabel = input.placeholder = 'Search extensions';
    input.value = query;
    label.append(glyph('search'), input);
    screen_area.append(results, label);

    /*
     * update() — search and page folders without losing the insertion point
     */
    function update() {
        const term = query.trim().toLowerCase();
        if (term) {
            const matches = [];
            for (const id of library.order) {
                if (library.lookup.get(id).search.includes(term)) {
                    matches.push(id);
                }
            }
            tools_page(results, matches);
            return;
        }
        const folders = element('div', 'folders');
        const total = Math.ceil(names.length / 4);
        page = Math.max(0, Math.min(page, total - 1));
        for (const name of names.slice(page * 4, page * 4 + 4)) {
            const card = control('', 'folder', function () {
                folder = name;
                page = 0;
                render();
            });
            card.title = name;
            const preview = element('span', 'mini');
            for (const id of library.folders.get(name).slice(0, 4)) {
                preview.append(icon(library.lookup.get(id)));
            }
            card.append(preview, element('span', '', name));
            folders.append(card);
        }
        results.replaceChildren(folders);
        if (total > 1) {
            results.append(pager(total, update));
        }
        if (!total) {
            results.append(element('p', 'empty', 'You have no extensions yet.'), control('Open Moss', 'btn', function () { return open_page('dashboard/index.html'); }));
        }
    }
    input.addEventListener('input', function () {
        query = input.value;
        page = 0;
        update();
    });
    update();
}

/*
 * create_view() — offer useful starting points and keep code one step further away
 */
function create_view() {
    screen_area.append(element('h1', '', 'Create your own'));
    for (const [key, title, symbol, subtitle] of [
        ['hide', 'Hide something', 'hide', 'Hide a comments section'],
        ['text', 'Improve this page', 'text', 'Enlarge article text'],
        ['collector', 'Save something', 'save', 'Collect selected quotes'],
        ['recorder', 'Automate a task', 'record', 'Record a sequence of clicks'],
    ]) {
        const item = line(title, symbol, subtitle, async function () {
            if (key === 'collector' || key === 'recorder') {
                const scope = site_url && key === 'recorder' ? '&site=' + encodeURIComponent(new URL(site_url).origin) : '';
                await open_page('studio/index.html?starter=' + key + scope);
                return;
            }
            prior = key;
            back();
            screen_area.append(element('h1', '', subtitle));
            if (!site_url) {
                screen_area.append(element('p', '', 'Open a website to create this tool.'));
                return;
            }
            screen_area.append(element('p', '', 'Create a tool for ' + new URL(site_url).host + '. It starts turned off. ' +
                (key === 'hide' ? 'Works with sections marked as comments.' : 'Applies to paragraphs inside articles.')),
            control('Add to Moss', 'btn primary', async function () {
                await current_tab();
                const id = store.new_id();
                await store.put_script({ id, created_at: Date.now(), enabled: false, code: site_recipe(key, site_url) });
                await update_library();
                view = 'site';
                page = Math.max(0, Math.floor(library.site.indexOf(id) / 6));
                render();
                prior = 'tool-' + id;
                detail(library.lookup.get(id));
            }));
        });
        item.id = key;
        screen_area.append(item);
    }
    screen_area.append(
        control(site_url ? 'New extension for this site' : 'New extension', 'btn primary', async function () {
            await start_new(tab);
            window.close();
        }),
    );
}

/*
 * render() — route one screen at a time
 */
function render() {
    status();
    page_status.textContent = '';
    pause.replaceChildren(glyph(enabled ? 'pause' : 'play'), enabled ? 'Pause all' : 'Resume all');
    for (const item of document.querySelectorAll('nav button')) {
        item.ariaPressed = String(item.dataset.view === view);
    }
    screen_area.replaceChildren();
    if (view === 'site') {
        tools_page(screen_area, library.site);
    } else if (view === 'all') {
        library_view();
    } else {
        create_view();
    }
}

/*
 * navigate(name) — start a new view with a blank search
 */
function navigate(name) {
    query = '';
    folder = '';
    view = name;
    page = 0;
    render();
}

/*
 * keyboard(event) — support direct library search and paging
 */
function keyboard(event) {
    const input = screen_area.querySelector('input');
    if (event.key === 'Escape' && (query || screen_area.querySelector('.back'))) {
        event.preventDefault();
        const previous = screen_area.querySelector('.back');
        if (previous) {
            previous.click();
        } else {
            input.value = '';
            input.dispatchEvent(new Event('input'));
            input.focus();
        }
    } else if (event.target !== input && event.key === '/' && !event.metaKey && !event.altKey && !event.ctrlKey) {
        event.preventDefault();
        if (!input) {
            navigate('all');
        }
        screen_area.querySelector('input').focus();
    } else if (event.target !== input && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        const arrows = screen_area.querySelectorAll('.pager button:not(.dot)');
        if (arrows.length) {
            arrows[event.key === 'ArrowLeft' ? 0 : 1].click();
        }
    }
}

/*
 * main() — load the active site and the complete library before showing controls
 */
async function main() {
    mount_wordmark(document);
    init_theme(document.getElementById('theme-toggle'));
    void install_ambient();
    document.getElementById('open-dashboard').onclick = function () { return open_page('dashboard/index.html'); };
    [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    site_url = tab && /^https?:/.test(tab.url) ? tab.url : '';
    const host = document.getElementById('host');
    host.title = host.textContent = site_url ? new URL(site_url).host : '';
    settings = resolve_settings(await store.load_settings_raw());
    enabled = await store.load_moss_enabled();
    const reply = await chrome.runtime.sendMessage({ type: 'status' });
    state = reply && reply.ok ? reply.value : {};
    await update_library();
    const recent = (await chrome.storage.session.get(position_key))[position_key];
    if (recent && tab && tab.id === recent.id && host.title === recent.host) {
        page = recent.page;
    }
    pause.hidden = false;
    /*
     * return_to_pause() -> restore the launcher and focus the updated global action
     */
    function return_to_pause() {
        render();
        pause.focus();
    }
    pause.addEventListener('click', async function () {
        back(return_to_pause);
        const label = enabled ? 'Pause all' : 'Resume all';
        const mode = settings['general.on_switch'];
        const message = mode === 'all' ? 'Chrome will reload all matching pages. Save your work first.' :
            (mode === 'active' ? 'Chrome will reload this tab. Save your work first.' : 'Open pages keep their current state until you reload them.');
        const preview = element('p', '', message);
        screen_area.append(element('h1', '', label + ' extensions?'), preview,
            control(label + ' extensions', 'btn primary', async function () {
                await store.save_moss_enabled(!enabled);
                enabled = !enabled;
                return_to_pause();
            }));
        if (mode !== 'nothing') {
            screen_area.append(control(label + ' without reloading', 'btn', async function () {
                await chrome.storage.local.set({ moss_enabled: !enabled, skip_switch_reload: crypto.randomUUID() });
                enabled = !enabled;
                return_to_pause();
            }));
            const reply = await chrome.runtime.sendMessage({ type: 'switch.preview' });
            if (reply && reply.ok) {
                const sites = reply.value;
                preview.textContent = sites.length ? message + ' ' + sites.length + ' matching tabs · ' +
                    sites.slice(0, 4).join(', ') + (sites.length > 4 ? '…' : '') : 'No matching tabs will reload.';
            }
        }
    });
    for (const item of document.querySelectorAll('nav button')) {
        item.disabled = false;
        item.addEventListener('click', function () { navigate(item.dataset.view); });
    }
    screen_area.ariaBusy = 'false';
    document.addEventListener('keydown', keyboard);
    render();
}

main().catch(function () {
    screen_area.ariaBusy = 'false';
    screen_area.replaceChildren(element('p', 'empty', 'Couldn’t open your extensions. Try again or open Moss.'),
        control('Retry', 'btn primary', function () { location.reload(); }));
});
