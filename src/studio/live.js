'use strict';

import { slugify } from '../lib/bundler.js';
import { mount_wordmark } from '../lib/glyphs.js';
import { render_preview_shell } from '../lib/preview-shell.js';
import { install_ambient } from '../lib/ambient.js';
import { install_motion } from '../lib/motion.js';
import { init_theme } from '../lib/theme.js';
import { install_watch } from '../lib/watch.js';
import { compile_studio, parse_scope_patterns, PLACES, render_view, VIEW_CSS } from '../lib/studio.js';
import { actions_for, PRIMARY_ACTION } from '../lib/studio-actions.js';
import { append_entry } from '../lib/studio-collection.js';
import { mount_recorder } from '../lib/studio-recorder.js';
import { export_only_places, load_studio_apps, runs_on_page, studio_app_data_key, toggle_studio_app } from '../lib/studio-moss.js';
import { with_icons } from '../lib/app_icon.js';
import { load_looks, seed_for } from '../lib/extensions_list.js';
import { png_icons } from '../lib/icon_png.js';
import { zip } from '../lib/zip.js';
import { install_panel_bar } from './panel_bar.js';
import { answer_request } from './web_answers.js';

install_watch();

let current_app = null;
let current_place = 'popup';
let app_data = { entries: [], sample: null, last_run: null };

/*
 * by_id(id) -> element by id
 */
function by_id(id) {
    return document.getElementById(id);
}

/*
 * set_status(message) -> update status banner
 */
function set_status(message) {
    by_id('live-status').textContent = message;
}

/*
 * load_app_data(app_id) -> read persistent app data from chrome.storage.local
 */
async function load_app_data(app_id) {
    const key = studio_app_data_key(app_id);
    const got = await chrome.storage.local.get(key);
    const saved = got[key] || {};
    app_data = {
        entries: Array.isArray(saved.entries) ? saved.entries : [],
        sample: typeof saved.sample === 'string' ? saved.sample : null,
        last_run: saved.last_run || null,
    };
}

/*
 * save_app_data(app_id) -> persist app data to chrome.storage.local
 */
async function save_app_data(app_id) {
    const key = studio_app_data_key(app_id);
    await chrome.storage.local.set({ [key]: app_data });
}

/*
 * trigger_download(text) -> download text as a local file
 */
function trigger_download(text) {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'moss-result.txt';
    link.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
}

/*
 * run_live_action(code, input) -> execute authored action in isolated sandbox with live persistence
 */
function run_live_action(code, input) {
    const spec = current_app.spec;
    return new Promise(function (resolve, reject) {
        const channel = new MessageChannel();
        /*
         * stop() -> give up on an action that never answered
         */
        function stop() {
            channel.port1.close();
            reject(new Error('The action runner did not respond.'));
        }

        let timer = setTimeout(stop, 2500);
        channel.port1.onmessage = async function (event) {
            if (event.data.request) {
                // The action is waiting for the web, so its answer takes as long as the site does.
                clearTimeout(timer);
                timer = setTimeout(stop, 40000);
                answer_request(channel.port1, event.data.request, spec, Number(by_id('target-tab').value));
                return;
            }
            clearTimeout(timer);
            channel.port1.close();
            if (!event.data.ok) {
                reject(new Error(event.data.result));
                return;
            }
            if (spec.capabilities.includes('collection') && Array.isArray(event.data.entries)) {
                let next = [];
                try {
                    for (const value of event.data.entries.slice().reverse()) {
                        next = append_entry(next, value);
                    }
                } catch (error) {
                    reject(error);
                    return;
                }
                app_data.entries = next;
                await save_app_data(current_app.id);
                render_collection();
            }
            if (Array.isArray(event.data.downloads)) {
                for (const text of event.data.downloads) {
                    trigger_download(text);
                }
            }
            resolve(event.data.result);
        };
        document.querySelector('iframe[src="sandbox.html"]').contentWindow.postMessage(
            {
                kind: 'moss-studio-action',
                code: code,
                input: input,
                entries: app_data.entries,
                append: append_entry.toString(),
                capabilities: spec.capabilities,
                live: true,
            },
            '*',
            [channel.port2],
        );
    });
}

/*
 * action_for_place(spec, place) -> bound action object for placement
 */
function action_for_place(spec, place) {
    const id = (spec.bindings && spec.bindings[place]) || PRIMARY_ACTION;
    for (const action of actions_for(spec)) {
        if (action.id === id) {
            return action;
        }
    }
    return actions_for(spec)[0];
}

/*
 * render_collection() -> render persistent saved items for collection apps
 */
function render_collection() {
    const panel = by_id('live-collection');
    if (!current_app.spec.capabilities.includes('collection')) {
        panel.hidden = true;
        return;
    }
    panel.hidden = false;
    const list = by_id('collection-list');
    list.replaceChildren();
    by_id('collection-count').textContent = app_data.entries.length ? app_data.entries.length + ' saved' : 'Empty';
    for (let i = 0; i < app_data.entries.length; i++) {
        const text = app_data.entries[i];
        const row = document.createElement('li');
        const span = document.createElement('span');
        span.textContent = text;
        const undo = document.createElement('button');
        undo.type = 'button';
        undo.className = 'btn ghost';
        undo.textContent = 'Remove';
        undo.onclick = async function () {
            app_data.entries.splice(i, 1);
            await save_app_data(current_app.id);
            render_collection();
        };
        row.append(span, undo);
        list.append(row);
    }
}

/*
 * render_place_tabs() -> render placement switcher tabs
 */
function render_place_tabs() {
    const nav = by_id('place-tabs');
    nav.replaceChildren();
    const places = current_app.spec.places;
    nav.hidden = places.length < 2; // nothing to switch between
    if (!places.includes(current_place)) {
        current_place = places[0];
    }
    for (const place of places) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = PLACES[place] || place;
        button.setAttribute('aria-pressed', String(place === current_place));
        button.onclick = function () {
            current_place = place;
            render_place_tabs();
            render_live_view();
        };
        nav.append(button);
    }
}

/*
 * render_live_view() -> render the active placement as a working extension surface
 */
function render_live_view() {
    const spec = current_app.spec;
    const container = by_id('live-view');
    container.replaceChildren();
    render_preview_shell({
        frame: by_id('browser-frame'),
        chrome: by_id('frame-chrome'),
        webpage: by_id('frame-webpage'),
        lead: by_id('surface-lead'),
    }, {
        place: current_place,
        name: spec.name,
        sample: app_data.sample !== null ? app_data.sample : spec.sample,
        scope: spec.scope,
        shortcut_key: spec.shortcut_key,
    });
    if (spec.kind === 'recorder') {
        // A picture of its panel. Recording happens on the website itself.
        mount_recorder(container, {
            read: async function () { return undefined; }, write: async function () {}, remove: async function () {},
        }, spec.name, true, false, null, spec.automation || {});
        return;
    }

    const action = action_for_place(spec, current_place);
    const view_spec = { ...spec, label: action.label };
    if (app_data.sample !== null) {
        view_spec.sample = app_data.sample;
    }
    render_view(container, view_spec, async function (input, id) {
        const chosen = id ? action_for_place(spec, id) : action;
        let target_code = chosen.code;
        if (id) {
            for (const item of actions_for(spec)) {
                if (item.id === id) {
                    target_code = item.code;
                    break;
                }
            }
        }
        return run_live_action(target_code, input);
    }, async function (sample) {
        app_data.sample = sample;
        await save_app_data(current_app.id);
    });

    const has_trigger = spec.places.includes('menu') || spec.places.includes('shortcut') || spec.places.includes('toolbar');
    by_id('live-triggers').hidden = !has_trigger;
}

/*
 * site_address(scope) -> the first website in the scope, or '' when it covers every site
 */
function site_address(scope) {
    for (const pattern of parse_scope_patterns(scope || '')) {
        const match = /^(https?):\/\/([^*/]+)(\/[^*]*)?/.exec(pattern);
        if (match) {
            return match[1] + '://' + match[2] + (match[3] || '/');
        }
    }
    return '';
}

/*
 * render_note() -> say where the extension works now, and what has to wait for an export
 */
function render_note() {
    const spec = current_app.spec;
    const waiting = [];
    for (const place of export_only_places(spec)) {
        waiting.push(PLACES[place] || place);
    }
    let text = '';
    if (runs_on_page(spec)) {
        const site = site_address(spec.scope);
        text = chrome.userScripts ? 'It is on ' + (site ? new URL(site).host : 'every website') + ' now. Reload pages that were already open.' :
            'Turn on Allow User Scripts for Moss in Chrome, then open the website.';
        by_id('open-site').textContent = chrome.userScripts ? 'Open the website' : 'Open extension details';
        by_id('open-site').onclick = function () {
            chrome.tabs.create({ url: chrome.userScripts ? site || 'https://example.com/' : 'chrome://extensions/?id=' + chrome.runtime.id });
        };
    }
    if (waiting.length) {
        text += (text ? ' ' : '') + waiting.join(', ') + ': starts working after 3 Export. You can try it here first.';
    }
    by_id('open-site').hidden = !runs_on_page(spec);
    by_id('live-note-text').textContent = text;
    by_id('live-note').hidden = !text;
}

/*
 * fill_target(wanted) -> list the open website tabs, newest first, for tools that read a page
 */
async function fill_target(wanted) {
    const field = by_id('target-tab');
    by_id('target').hidden = !current_app.spec.capabilities.includes('page');
    const chosen = Number(field.value) || wanted;
    const tabs = await chrome.tabs.query({ url: ['https://*/*', 'http://*/*'] });
    tabs.sort(function (a, b) { return (b.lastAccessed || 0) - (a.lastAccessed || 0); });
    field.replaceChildren();
    for (const tab of tabs) {
        field.add(new Option(tab.title || tab.url, String(tab.id), false, tab.id === chosen));
    }
    if (!tabs.length) {
        field.add(new Option('Open a website in another tab first', ''));
    }
}

/*
 * run_from_menu() -> run the right-click action on the text selected on a website
 */
async function run_from_menu() {
    const request = (await chrome.storage.session.get('studio_run')).studio_run;
    await chrome.storage.session.remove('studio_run');
    history.replaceState(null, '', location.pathname + '?app=' + encodeURIComponent(current_app.id));
    if (!request || request.app_id !== current_app.id) {
        return; // the page was reloaded; the action already ran
    }
    await fill_target(request.tab_id);
    try {
        set_status('Result: ' + await run_live_action(action_for_place(current_app.spec, 'menu').code, { text: request.text }));
    } catch (error) {
        set_status(error.message);
    }
}

/*
 * main() -> load the requested live Studio app and wire controls
 */
async function main() {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync('@scope (#live-view) {\n' + VIEW_CSS + '\n}');
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];

    const params = new URLSearchParams(location.search);
    const apps = await load_studio_apps();
    let app_id = params.get('app');
    if (!app_id || !apps[app_id]) {
        const ids = Object.keys(apps);
        app_id = ids.length ? ids[0] : '';
    }
    if (!app_id || !apps[app_id]) {
        by_id('app-name').textContent = 'This extension is not in use';
        set_status('Open it from Home and choose 2 Use.');
        return;
    }
    current_app = apps[app_id];
    await load_app_data(current_app.id);

    by_id('app-name').textContent = current_app.spec.name;
    document.title = current_app.spec.name + ' · Moss';
    by_id('app-version').textContent = 'v' + (current_app.spec.release || '1.0.0');
    by_id('edit-studio').href = 'index.html?project=' + encodeURIComponent(current_app.studio_id);

    const toggle = by_id('app-enabled');
    const badge = by_id('app-badge');
    const label = by_id('app-enabled-label');
    /*
     * sync_enabled_ui(on) -> reflect enabled state in header
     */
    function sync_enabled_ui(on) {
        toggle.checked = on;
        label.textContent = on ? 'On' : 'Paused';
        badge.textContent = on ? 'On' : 'Paused';
        badge.classList.toggle('paused', !on);
    }
    sync_enabled_ui(current_app.enabled !== false);
    toggle.onchange = async function () {
        await toggle_studio_app(current_app.id, toggle.checked);
        sync_enabled_ui(toggle.checked);
        set_status(toggle.checked ? 'Extension resumed.' : 'Extension paused.');
    };

    by_id('download-zip').onclick = async function () {
        const built = compile_studio(current_app.spec);
        const files = with_icons(built.files, await png_icons(seed_for(current_app.studio_id, await load_looks())));
        const url = URL.createObjectURL(new Blob([zip(files, new Date(1980, 0, 1))], { type: 'application/zip' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = slugify(current_app.spec.name) + '-extension.zip';
        link.click();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    };

    by_id('collection-download').onclick = function () {
        const url = URL.createObjectURL(new Blob([JSON.stringify({ version: 1, items: app_data.entries }, null, 2)], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'moss-saved-items.json';
        link.click();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    };

    by_id('collection-clear').onclick = async function () {
        if (!app_data.entries.length || !confirm('Clear all ' + app_data.entries.length + ' saved items?')) {
            return;
        }
        app_data.entries = [];
        await save_app_data(current_app.id);
        render_collection();
    };

    by_id('run-selection').onclick = async function () {
        const selection = window.getSelection().toString().trim() || by_id('live-sample-text').textContent.trim();
        const trigger_place = current_app.spec.places.includes('menu') ? 'menu' : (current_app.spec.places.includes('shortcut') ? 'shortcut' : 'toolbar');
        const action = action_for_place(current_app.spec, trigger_place);
        try {
            const result = await run_live_action(action.code, { text: selection });
            set_status('Result: ' + result);
        } catch (error) {
            set_status(error.message);
        }
    };

    by_id('open-test-tab').onclick = function () {
        chrome.tabs.create({ url: 'https://example.com' });
    };

    chrome.storage.onChanged.addListener(function (changes, area) {
        const key = studio_app_data_key(current_app.id);
        if (area === 'local' && changes[key]) {
            load_app_data(current_app.id).then(function () {
                render_collection();
            });
        }
    });

    mount_wordmark(document);
    install_panel_bar();
    install_motion();
    void install_ambient();
    init_theme(by_id('theme-toggle'));
    render_place_tabs();
    render_live_view();
    render_collection();
    render_note();
    await fill_target(Number(params.get('tab')) || 0);
    // Follow the website tabs as they open, load and close.
    chrome.tabs.onUpdated.addListener(function () { void fill_target(0); });
    chrome.tabs.onRemoved.addListener(function () { void fill_target(0); });
    if (params.has('run')) {
        // The runner answers only once it has loaded.
        if (document.readyState === 'complete') {
            await run_from_menu();
        } else {
            window.addEventListener('load', function () { void run_from_menu(); }, { once: true });
        }
    }
}

main();
