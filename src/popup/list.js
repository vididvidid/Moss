'use strict';
/*
 * Toolbar popup, laid out like a phone's home screen: pages with the extensions of this
 * website first, the App Library last. Pressing an icon shows its switch and its commands.
 *
 * struct popup {
 *     tab: chrome tab | null;       the active tab
 *     url: string;                  its address, '' when Chrome keeps it private
 *     settings: resolved settings;
 *     status: object;               errors, from the service worker
 *     items: struct item[];         every extension (extensions_list.js)
 *     commands: object[];           menu commands offered on this tab: { script_id, caption, conn, id }
 * }
 */
import { install_ambient } from '../lib/ambient.js';
import { app_grid, app_sheet, folder_card } from '../lib/app_library.js';
import { with_blocked_pages } from '../lib/bundler.js';
import { by_folder, list_extensions, load_looks, problem_of, switch_item } from '../lib/extensions_list.js';
import { glyph, mount_wordmark } from '../lib/glyphs.js';
import { url_matches } from '../lib/meta.js';
import { stops_cleanly } from '../lib/page_blocks.js';
import { resolve_settings } from '../lib/settings.js';
import { load_moss_enabled, load_scripts, load_settings_raw, save_moss_enabled } from '../lib/store.js';
import { load_studio_apps } from '../lib/studio-moss.js';
import { init_theme } from '../lib/theme.js';
import { show_beside, start_new } from '../studio/side_panel.js';
import { install_watch } from '../lib/watch.js';

install_watch();

const PAGE_ICONS = 16;   // four rows of four

const popup = { tab: null, url: '', settings: resolve_settings({}), status: {}, items: [], commands: [] };
let page_now = 0;     // the page in view, from the left
let back_to = null;   // draws the page behind the open one

/*
 * $(id) -> the element with that id
 */
function $(id) {
    return document.getElementById(id);
}

/*
 * el(tag, class_name, text) -> a new element
 */
function el(tag, class_name, text) {
    const node = document.createElement(tag);
    if (class_name) {
        node.className = class_name;
    }
    if (text !== undefined) {
        node.textContent = text;
    }
    return node;
}

/*
 * open_page(path) — open an extension page in a tab and close the popup
 */
async function open_page(path) {
    await chrome.tabs.create({ url: chrome.runtime.getURL(`src/${path}`) });
    window.close();
}

/*
 * reload_tab() — reload the active tab once the service worker has re-registered scripts
 */
async function reload_tab() {
    $('reload-bar').hidden = true;
    if (popup.tab === null) {
        return;
    }
    try {
        await chrome.runtime.sendMessage({ type: 'sync.wait' });
    } catch (e) {
        // worker unreachable: reload anyway, the change is stored
    }
    await chrome.tabs.reload(popup.tab.id);
}

/*
 * mode_of(item) -> the sandbox an extension runs in, options first
 */
function mode_of(item) {
    return (item.script.options && item.script.options.sandbox) || item.meta.sandbox;
}

/*
 * runs_here(item) -> true if it belongs to the open website
 */
function runs_here(item) {
    return item.script !== null && mode_of(item) !== 'extension' && popup.url !== '' &&
        url_matches(item.meta, popup.url, with_blocked_pages(item.script.options || {}, popup.settings));
}

/*
 * on_front(item) -> true if it belongs on the first pages: made for this website, or a tool
 * that is on and works anywhere
 */
function on_front(item) {
    if (item.script === null || (!item.script.enabled && popup.settings['popup.hide_disabled'])) {
        return false;
    }
    return runs_here(item) || (item.script.enabled && mode_of(item) === 'extension');
}

/*
 * problem(item) -> what went wrong with an extension, or ''
 */
function problem(item) {
    return problem_of(item, popup.status);
}

/*
 * load_items() — read every extension again
 */
async function load_items() {
    const [scripts, apps, looks] = await Promise.all([load_scripts(), load_studio_apps(), load_looks()]);
    popup.items = list_extensions(scripts, apps, looks);
}

/*
 * stop_in_page(name) -> { stopped, typed }. Runs inside the website, so it may not use anything
 * outside itself. stopped: the extension with that name took its change back. typed: a field holds
 * something that loading the page again would lose. What is in it is not read out of the page.
 */
function stop_in_page(name) {
    const stopped = name !== '' && !document.dispatchEvent(new Event('moss-stop:' + name, { cancelable: true }));
    let typed = false;
    for (const field of document.querySelectorAll('input, textarea, select, [contenteditable=""], [contenteditable=true]')) {
        if (field.localName === 'select') {
            for (const option of field.options) {
                typed = typed || (option.selected !== option.defaultSelected && field.selectedIndex > 0);
            }
        } else if (['checkbox', 'radio'].includes(field.type)) {
            typed = typed || field.checked !== field.defaultChecked;
        } else if (field.type !== 'hidden') {
            typed = typed || (field.value === undefined ? document.activeElement === field : field.value !== field.defaultValue);
        }
    }
    return { stopped, typed };
}

/*
 * ask_page(name) -> { stopped, typed } from every frame of the open page; neither when Chrome does
 * not let Moss look
 */
async function ask_page(name) {
    const out = { stopped: false, typed: false };
    try {
        for (const { result } of await chrome.scripting.executeScript({ target: { tabId: popup.tab.id, allFrames: true }, func: stop_in_page, args: [name] })) {
            out.stopped = out.stopped || (result !== null && result.stopped);
            out.typed = out.typed || (result !== null && result.typed);
        }
    } catch (error) {
        // a page that Chrome protects: nothing of ours runs there
    }
    return out;
}

/*
 * toggle(item, on) — switch an extension, then do what popup.on_toggle says about the page
 */
async function toggle(item, on) {
    await switch_item(item, on);
    await load_items();
    draw_front();
    const choice = popup.settings['popup.on_toggle'];
    if (!runs_here(item)) {
        return;
    }
    const clean = !on && stops_cleanly(item.script.code);
    const page = await ask_page(clean ? item.meta.name : '');
    if ((clean && page.stopped) || choice === 'nothing') {
        $('reload-bar').hidden = true;
        return;
    }
    $('reload-words').textContent = page.typed ? 'You typed something on this page. Loading it again can lose that.' : 'Reload the page for the change to take effect.';
    if (choice === 'button' || page.typed) {
        $('reload-bar').hidden = false;
        return;
    }
    await reload_tab();
}

/*
 * show_inside(node, back) — a page over the front one; back() draws what was behind it
 */
function show_inside(node, back) {
    $('front').hidden = true;
    $('inside').hidden = false;
    $('inside-body').replaceChildren(node);
    back_to = back;
    $('back').focus();
}

/*
 * show_front() — back to the first page
 */
function show_front() {
    $('inside').hidden = true;
    $('front').hidden = false;
    back_to = null;
    keep_page();
}

/*
 * edit(item) — next to its website when it runs there now, otherwise in a tab of its own
 */
async function edit(item) {
    if (chrome.sidePanel && item.app === null && item.script !== null && item.script.enabled && runs_here(item)) {
        await show_beside(popup.tab, 'script.html?id=' + encodeURIComponent(item.script.id));
        window.close();
        return;
    }
    await open_page(item.href);
}

/*
 * open_item(item, back) — what one extension is and what can be done with it
 */
function open_item(item, back) {
    const actions = [{ label: 'Edit', run: function () { void edit(item); } }];
    const commands = el('div', 'app-commands');
    for (const command of popup.commands) {
        if (item.script !== null && command.script_id === item.script.id) {
            const button = el('button', 'btn primary', command.caption);
            button.type = 'button';
            button.addEventListener('click', async function () {
                await chrome.runtime.sendMessage({ type: 'menu.run', conn: command.conn, id: command.id });
                window.close();
            });
            commands.append(button);
        }
    }
    if (item.app && !commands.children.length) {
        actions.unshift({ label: 'Open', style: 'primary', run: function () { void open_page('studio/live.html?app=' + encodeURIComponent(item.app.id)); } });
    }
    if (item.script !== null && problem(item)) {
        actions.push({ label: 'Clear the error', run: async function () {
            await chrome.runtime.sendMessage({ type: 'errors.clear', id: item.script.id });
            delete (popup.status.script_errors || {})[item.script.id];
            draw_front();
            open_item(item, back);
        } });
    }
    const sheet = app_sheet(item, { problem, toggle: function (entry, on) { void toggle(entry, on); }, actions });
    if (commands.children.length) {
        sheet.querySelector('.sheet-actions').before(commands);
    }
    show_inside(sheet, back);
}

/*
 * open_folder(name) — every extension in one folder
 */
function open_folder(name) {
    const page = el('div');
    page.append(el('h2', '', name), app_grid(by_folder(popup.items).get(name) || [], {
        problem, open: function (item) { open_item(item, function () { open_folder(name); }); },
    }));
    show_inside(page, show_front);
}

/*
 * mark_dot() — show which page is in view
 */
function mark_dot() {
    if ($('front').hidden) {
        return; // out of sight, a page has no width
    }
    page_now = Math.round($('pages').scrollLeft / $('pages').clientWidth);
    for (const [index, dot] of [...$('dots').children].entries()) {
        if (index === page_now) {
            dot.setAttribute('aria-current', 'page');
        } else {
            dot.removeAttribute('aria-current');
        }
    }
}

/*
 * go_page(index) — slide to a page
 */
function go_page(index) {
    $('pages').scrollTo({ left: index * $('pages').clientWidth });
}

/*
 * keep_page() — put the page back in view after the pages were drawn again or hidden
 */
function keep_page() {
    $('pages').scrollTo({ left: page_now * $('pages').clientWidth, behavior: 'instant' });
    mark_dot();
}

/*
 * draw_pages() — icons of this website's extensions, sixteen to a page, and a dot per page
 */
function draw_pages() {
    const front = [];
    for (const on of [true, false]) {
        for (const item of popup.items) {
            if (on_front(item) && item.script.enabled === on) {
                front.push(item);
            }
        }
    }
    for (const old of $('pages').querySelectorAll('.home-page')) {
        old.remove();
    }
    const library = popup.settings['popup.layout'] !== 'list';
    const open = function (item) { open_item(item, show_front); };
    for (let i = 0; i < front.length; i += PAGE_ICONS) {
        const page = el('section', 'page home-page');
        page.setAttribute('aria-label', 'On this page');
        page.append(app_grid(front.slice(i, i + PAGE_ICONS), { problem, open }));
        $('library-page').before(page);
    }
    if (front.length === 0 && !library) {
        const page = el('section', 'page home-page');
        page.append(el('p', 'empty', 'Nothing runs on this page.'));
        $('library-page').before(page);
    }
    $('library-page').hidden = !library;
    const dots = [];
    const count = $('pages').querySelectorAll('.page:not([hidden])').length;
    for (let i = 0; count > 1 && i < count; i++) {
        const dot = el('button', 'dot');
        dot.type = 'button';
        dot.setAttribute('aria-label', library && i === count - 1 ? 'App Library' : 'Page ' + (i + 1));
        dot.addEventListener('click', function () { go_page(i); });
        dots.push(dot);
    }
    $('dots').replaceChildren(...dots);
    keep_page();
}

/*
 * draw_library() — every extension in folders, or what matches the search
 */
function draw_library() {
    const query = $('app-search').value.trim().toLowerCase();
    const open = function (item) { open_item(item, show_front); };
    if (query) {
        const items = [];
        for (const item of popup.items) {
            if (item.search.includes(query) || item.folder.toLowerCase().includes(query)) {
                items.push(item);
            }
        }
        $('library').replaceChildren(items.length ? app_grid(items, { problem, open }) : el('p', 'empty', 'No extension matches.'));
        return;
    }
    const folders = el('div', 'folders');
    for (const [name, items] of by_folder(popup.items)) {
        folders.append(folder_card(name, items, { problem, open, folder: open_folder }));
    }
    $('library').replaceChildren(folders);
}

/*
 * draw_front() — every page, from what is known now
 */
function draw_front() {
    draw_library();
    draw_pages();
}

/*
 * load_commands() — menu commands that running extensions offer on this tab
 */
async function load_commands() {
    const reply = await chrome.runtime.sendMessage({ type: 'menu.list', tab_id: popup.tab !== null ? popup.tab.id : -1 });
    popup.commands = reply && reply.ok ? reply.value : [];
}

/*
 * render_moss_enabled(on) — the global switch in the header and the "switched off" banner
 */
function render_moss_enabled(on) {
    $('moss-enabled').checked = on;
    $('off-banner').hidden = on;
}

/*
 * wire() — connect every button
 */
function wire() {
    $('reload').addEventListener('click', reload_tab);
    $('fix').addEventListener('click', function () {
        chrome.tabs.create({ url: `chrome://extensions/?id=${chrome.runtime.id}` });
    });
    $('back').addEventListener('click', function () { back_to(); });
    $('app-search').addEventListener('input', draw_library);
    $('open-home').addEventListener('click', function () { void open_page('dashboard/index.html'); });
    $('pages').addEventListener('scroll', mark_dot);
    // A mouse wheel has no sideways: on a page of icons it turns the page.
    let turned = 0;
    $('pages').addEventListener('wheel', function (event) {
        if (Math.abs(event.deltaX) > Math.abs(event.deltaY) || event.target.closest('#library-page')) {
            return;
        }
        event.preventDefault();
        if (event.timeStamp - turned > 350) {
            turned = event.timeStamp;
            go_page(page_now + Math.sign(event.deltaY));
        }
    }, { passive: false });
    document.addEventListener('keydown', function (event) {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
        if (step && !$('front').hidden && event.target !== $('app-search')) {
            event.preventDefault();
            go_page(page_now + step);
        }
    });
    $('new-here').addEventListener('click', async function () {
        await start_new(popup.tab);
        window.close();
    });
    $('moss-enabled').addEventListener('change', async function () {
        const on = $('moss-enabled').checked;
        render_moss_enabled(on);
        await save_moss_enabled(on); // the service worker reloads the pages it affects
    });
}

/*
 * main() — build the popup for the active tab
 */
async function main() {
    mount_wordmark(document);
    void install_ambient();
    init_theme(null);
    for (const item of document.querySelectorAll('[data-glyph]')) {
        item.prepend(glyph(item.dataset.glyph));
    }
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    popup.tab = tabs.length > 0 ? tabs[0] : null;
    popup.url = popup.tab !== null && popup.tab.url ? popup.tab.url : '';
    popup.settings = resolve_settings(await load_settings_raw());
    render_moss_enabled(await load_moss_enabled());
    wire();
    const reply = await chrome.runtime.sendMessage({ type: 'status' });
    popup.status = reply && reply.ok ? reply.value : {};
    $('banner').hidden = popup.status.user_scripts !== false;
    await Promise.all([load_items(), load_commands()]);
    draw_front();
}

main();
