'use strict';

import { project_manifest, validate_project, release_version } from './project.js';
import { mount_collection } from './studio-collection.js';
import { action_bundle, actions_for, PRIMARY_ACTION, validate_actions } from './studio-actions.js';
import { compile_blocks } from './studio-blocks.js';
import { component_bundle, render_block, validate_layout } from './studio-components.js';
import { allow_download, external_listener, package_capabilities, validate_capabilities } from './studio-capabilities.js';
import { mount_recorder } from './studio-recorder.js';
import { attach_device } from './automation-device.js';
import { attach_split } from './automation-split.js';
import { recorder_worker } from './studio-recorder-worker.js';
import { mount_recorder_panel } from './studio-recorder-panel.js';

export const PLACEMENTS = {
    popup: { label: 'Toolbar popup', hint: 'Open from the extension icon', view: 'popup' },
    panel: { label: 'Side panel', hint: 'Keep a view alongside the website', view: 'asset', access: 'Open the browser side panel.' },
    menu: { label: 'Right-click menu', hint: 'Act on selected text', trigger: 'selection', access: 'Show an action when text is selected.' },
    page: { label: 'On the page', hint: 'Show a floating panel on a site you choose', view: 'content' },
    options: { label: 'Settings page', hint: 'Remember an input across extension views', view: 'options', access: 'Save the text field across extension views.' },
    newtab: { label: 'New tab', hint: 'Replace the new-tab page', view: 'asset' },
    shortcut: { label: 'Keyboard shortcut', hint: 'Act on the current selection from the keyboard', trigger: 'command' },
    toolbar: { label: 'Toolbar click', hint: 'Run immediately from the icon', trigger: 'click' },
    alarm: { label: 'Scheduled task', hint: 'Run periodically in the background', trigger: 'alarm', access: 'Run the action every 15 minutes.' },
};

export const PLACES = {};
for (const [id, placement] of Object.entries(PLACEMENTS)) {
    PLACES[id] = placement.label;
}

const STARTER_BLOCKS = [{ type: 'count', what: 'Words' }];

export const STARTER = {
    version: 1,
    name: 'Word counter',
    label: 'Count words',
    places: ['popup'],
    sample: 'hello moss',
    scope: 'http://localhost/*',
    theme: 'system',
    blocks: STARTER_BLOCKS,
    code: compile_blocks(STARTER_BLOCKS),
};

export const DEFAULT_LAYOUT = [
    { id: 'heading', type: 'heading' },
    { id: 'field', type: 'field' },
    { id: 'action', type: 'button' },
    { id: 'result', type: 'result' },
];

export const RECORDER_STARTER = {
    ...STARTER, name: 'Click recorder', kind: 'recorder', places: ['page'], code: 'return true;', blocks: undefined,
};

const SHELL = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Moss extension</title><link rel="stylesheet" href="view.css"><main></main><script src="view.js"></script></html>';

export const VIEW_CSS = [
    ':host,:root,:scope{color-scheme:light dark;font:400 16px/1.45 Nunito,-apple-system,BlinkMacSystemFont,Inter,system-ui,sans-serif;letter-spacing:-.012em;--studio-radius:12px;--studio-gap:12px}',
    ':root:has(.studio-form[data-colors=light]),:scope:has(.studio-form[data-colors=light]),main:has(.studio-form[data-colors=light]){color-scheme:light}',
    ':root:has(.studio-form[data-colors=dark]),:scope:has(.studio-form[data-colors=dark]),main:has(.studio-form[data-colors=dark]){color-scheme:dark}',
    ':scope,:root,main,.studio-form{color:light-dark(#15211a,#ecf2ee);background:light-dark(#ffffff,#1a211d);--studio-accent:light-dark(#1e7a4c,#46bd76);--studio-accent-text:light-dark(#ffffff,#0b1f14)}',
    '*{box-sizing:border-box} main{max-width:640px;margin:auto;padding:24px} [hidden]{display:none!important}',
    'form{display:grid;gap:var(--studio-gap,12px);overflow-wrap:anywhere} h1{font-size:22px;line-height:1.2;letter-spacing:-.025em;margin:0 0 4px;font-weight:700}',
    'label{display:grid;gap:4px;font-size:14px} input,button,textarea,select{font:inherit;font-size:16px;letter-spacing:inherit;min-width:0;max-width:100%;min-height:44px;padding:8px 12px;border:1px solid light-dark(#c8d1c9,#36443c);border-radius:var(--studio-radius,12px);color:inherit;background:light-dark(#f3f5f1,#111614)}',
    'input[type=checkbox]{width:20px;height:20px;min-height:0;accent-color:var(--studio-accent)} label:has(input[type=checkbox]){display:flex;align-items:center;gap:8px;min-height:44px;cursor:pointer}',
    'textarea{resize:vertical;width:100%} button{background:var(--studio-accent,#1e7a4c);color:var(--studio-accent-text,#ffffff);font-weight:700;cursor:pointer;border-color:transparent;overflow-wrap:anywhere}',
    'button:is(:disabled,[aria-disabled=true]){opacity:.5;cursor:default} button:hover:enabled:not([aria-disabled=true]){filter:brightness(.94)}',
    ':focus-visible{outline:3px solid var(--studio-accent,#1e7a4c);outline-offset:2px}',
    '.studio-form.row{grid-template-columns:repeat(auto-fit,minmax(min(100%,144px),1fr));align-items:end}',
    '.studio-form.row :is(h1,output,progress,.studio-section){grid-column:1/-1}',
    '.studio-section,.studio-note{padding:12px;background:light-dark(#f3f5f1,#242e29);border-radius:var(--studio-radius,12px)}',
    '.studio-form :is(h2,p,ul){margin:4px 0} .studio-form dialog{max-width:min(480px,90vw);border:0;padding:24px;border-radius:20px}',
    '.studio-form [data-toast]{padding:8px 12px;border-radius:var(--studio-radius,12px);background:var(--studio-accent,#1e7a4c);color:var(--studio-accent-text,#ffffff)}',
    '.studio-form dialog::backdrop{background:#10101866} .studio-form dialog button{margin:8px 8px 0 0}',
    'form.compact{--studio-gap:8px} form.spacious{--studio-gap:20px} output{white-space:pre-wrap;overflow-wrap:anywhere;min-height:1.45em}',
    '.recorder-controls{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin:16px 0}.recorder-controls label{width:100%}',
    '.recorder-controls button:not(:first-child),.recorder-more button,.recorder-controls~ol button{background:light-dark(#f3f5f1,#242e29);color:light-dark(#1a6b41,#5ed18b);font-size:14px}',
    '@media(forced-colors:active){button{border:1px solid ButtonText}}',
].join('\n');

/*
 * render_view(root, spec, run, save) -> render the action form in a document or shadow root
 */
export function render_view(root, spec, run, save, subscribe) {
    const form = document.createElement('form');
    form.dataset.colors = spec.colors || 'system';
    form.className = 'studio-form ' + spec.theme + ' ' + (spec.flow || 'stack');
    const heading = document.createElement('h1');
    heading.textContent = spec.name;
    const label = document.createElement('label');
    label.textContent = spec.field_label || 'Text';
    const field_type = spec.field_type || 'text';
    const input = document.createElement(field_type === 'multiline' ? 'textarea' : field_type === 'choice' ? 'select' : 'input');
    if (field_type === 'toggle') {
        input.type = 'checkbox';
    }
    if (field_type === 'choice') {
        for (const choice of spec.choices) {
            input.add(new Option(choice, choice));
        }
    }
    /*
     * show(value) -> set the bound value when it changes in another view
     */
    function show(value) {
        if (field_type === 'toggle') {
            input.checked = value === 'true';
        } else if (field_type !== 'choice' || spec.choices.includes(value)) {
            input.value = value;
        }
    }
    show(spec.sample);
    if (subscribe) {
        subscribe(show);
    }
    label.append(input);
    const button = document.createElement('button');
    button.textContent = spec.label;
    const result = document.createElement('output');
    result.setAttribute('aria-live', 'polite');
    const status = document.createElement('output');
    status.setAttribute('role', 'status');
    status.hidden = true;
    const controls = { heading, field: label, button, result };
    for (const block of spec.layout) {
        if (block.type === 'action_button') {
            const extra = document.createElement('button');
            extra.type = 'submit';
            extra.textContent = block.text;
            extra.dataset.action = block.action;
            form.append(extra);
        } else {
            form.append(Object.hasOwn(controls, block.type) ? controls[block.type] : render_block(block));
        }
    }
    root.replaceChildren(form, status);
    const confirm = form.querySelector('[data-confirm]');
    const toast = form.querySelector('[data-toast]');
    let toast_timer;
    let confirmed = false;
    let submitter = button;
    let running = false;
    if (confirm) {
        confirm.addEventListener('close', function () {
            submitter.focus();
            if (confirm.returnValue === 'confirm') {
                confirmed = true;
                form.requestSubmit(submitter);
            }
        });
    }
    form.addEventListener('submit', async function (event) {
        event.preventDefault();
        if (running || (confirm && confirm.open)) {
            return;
        }
        submitter = event.submitter || button;
        if (confirm && !confirmed) {
            confirm.returnValue = '';
            confirm.showModal();
            return;
        }
        confirmed = false;
        running = true;
        submitter.setAttribute('aria-disabled', 'true');
        for (const progress of form.querySelectorAll('progress')) {
            progress.hidden = false;
        }
        status.hidden = false;
        status.textContent = 'Running…';
        try {
            const text = field_type === 'toggle' ? String(input.checked) : input.value;
            const value = await run({ text }, submitter.dataset.action);
            if (!['string', 'number', 'boolean'].includes(typeof value)) {
                throw new Error('Return text, a number or a boolean.');
            }
            result.textContent = String(value);
            status.hidden = true;
            if (save) {
                await save(text);
            }
            if (toast) {
                toast.hidden = false;
                toast.textContent = toast.dataset.toast;
                clearTimeout(toast_timer);
                toast_timer = setTimeout(function () { toast.hidden = true; }, 2500);
            }
        } catch (error) {
            status.hidden = false;
            status.textContent = error.message || String(error);
        } finally {
            running = false;
            submitter.removeAttribute('aria-disabled');
            for (const progress of form.querySelectorAll('progress')) {
                progress.hidden = true;
            }
        }
    });
}

/*
 * parse_scope_patterns(scope) -> validated list of HTTP/HTTPS match patterns
 */
export function parse_scope_patterns(scope) {
    if (typeof scope !== 'string') {
        throw new Error('scope: enter one or more HTTP or HTTPS match patterns, such as http://localhost/*.');
    }
    const raw = scope.split(/[\n,]+/);
    const patterns = [];
    for (const item of raw) {
        const pattern = item.trim();
        if (!pattern) {
            continue;
        }
        if (!/^https?:\/\/(\*|\*\.[a-z0-9][a-z0-9.-]*|[a-z0-9][a-z0-9.-]*)(\/[^\s,]*)$/i.test(pattern)) {
            throw new Error('scope: enter HTTP or HTTPS match patterns, such as http://localhost/* or https://*/*. Omit the port.');
        }
        if (!patterns.includes(pattern)) {
            patterns.push(pattern);
        }
    }
    if (!patterns.length || patterns.length > 24) {
        throw new Error('scope: enter 1 to 24 HTTP or HTTPS match patterns.');
    }
    return patterns;
}

/*
 * validate_studio(spec) -> validated version 1 Studio source
 */
export function validate_studio(spec) {
    if (!spec || spec.version !== 1) {
        throw new Error('version: expected Studio source version 1.');
    }
    for (const [field, max] of [['name', 80], ['label', 80], ['sample', 4000], ['code', 50000]]) {
        if (typeof spec[field] !== 'string' || spec[field].length > max || (field !== 'sample' && !spec[field].trim())) {
            throw new Error(field + ': enter text up to ' + max + ' characters.');
        }
    }
    if (!Array.isArray(spec.places) || spec.places.length === 0 || new Set(spec.places).size !== spec.places.length) {
        throw new Error('places: choose one or more distinct placements.');
    }
    for (const place of spec.places) {
        if (typeof place !== 'string' || !Object.hasOwn(PLACES, place)) {
            throw new Error('places: unknown placement.');
        }
    }
    if (spec.kind !== undefined && (spec.kind !== 'recorder' || !spec.places.includes('page') || spec.places.length > 2 || (spec.places.length === 2 && !spec.places.includes('panel')))) {
        throw new Error('The click recorder requires On the page and optionally Side panel.');
    }
    if (spec.places.includes('toolbar') && spec.places.includes('popup')) {
        throw new Error('Toolbar click and Toolbar popup use the same browser action. Choose one.');
    }
    if (!['system', 'compact', 'spacious'].includes(spec.theme)) {
        throw new Error('theme: choose System, Compact or Spacious.');
    }
    if (spec.places.includes('page')) {
        parse_scope_patterns(spec.scope);
    }
    if (spec.field_label !== undefined && (typeof spec.field_label !== 'string' || !spec.field_label.trim() || spec.field_label.length > 80)) {
        throw new Error('field_label: enter up to 80 characters.');
    }
    const layout = validate_layout(spec.layout, DEFAULT_LAYOUT);
    const flow = spec.flow === undefined ? 'stack' : spec.flow;
    if (!['stack', 'row'].includes(flow)) {
        throw new Error('flow: choose Stack or Row.');
    }
    const colors = spec.colors === undefined ? 'system' : spec.colors;
    if (!['system', 'light', 'dark'].includes(colors)) {
        throw new Error('colors: choose System, Light or Dark.');
    }
    const field_type = spec.field_type === undefined ? 'text' : spec.field_type;
    const choices = spec.choices === undefined ? ['First choice', 'Second choice'] : spec.choices;
    if (!['text', 'multiline', 'toggle', 'choice'].includes(field_type)) {
        throw new Error('field_type: choose a supported input.');
    }
    if (!Array.isArray(choices) || !choices.length || choices.length > 12 || new Set(choices).size !== choices.length) {
        throw new Error('choices: provide 1 to 12 distinct options.');
    }
    for (const choice of choices) {
        if (typeof choice !== 'string' || !choice.trim() || choice.length > 80) {
            throw new Error('choices: each option must contain 1 to 80 characters.');
        }
    }
    const shortcut_key = spec.shortcut_key || '';
    if (shortcut_key && (typeof shortcut_key !== 'string' || !/^(Ctrl|Alt|Command|MacCtrl)\+(Shift\+)?[A-Z0-9]$/.test(shortcut_key))) {
        throw new Error('Shortcut: use a modifier and a letter or digit, such as Ctrl+Shift+Y.');
    }
    const automation = { device: false, companion: '', note: '' };
    if (spec.automation !== undefined && spec.kind !== 'recorder') {
        throw new Error('Automation choices require the click recorder starter.');
    }
    if (spec.automation !== undefined) {
        if (!spec.automation || typeof spec.automation !== 'object' || Array.isArray(spec.automation)) {
            throw new Error('Automation: choose device or an exact companion URL.');
        }
        automation.device = spec.automation.device === true;
        automation.note = spec.automation.note || '';
        if (typeof automation.note !== 'string' || automation.note.length > 1000) {
            throw new Error('Companion note: enter up to 1,000 characters.');
        }
        if (spec.automation.companion) {
            let destination;
            try {
                destination = new URL(spec.automation.companion);
            } catch (error) {
                throw new Error('Companion URL: enter an exact HTTP or HTTPS page.');
            }
            if (!['http:', 'https:'].includes(destination.protocol) || destination.username ||
                destination.password || destination.hash || destination.href.length > 1000) {
                throw new Error('Companion URL: use an HTTP or HTTPS page without credentials or fragments.');
            }
            automation.companion = destination.href;
        }
    }
    const capabilities = validate_capabilities(spec);
    if (spec.places.includes('page')) {
        for (const capability of capabilities) {
            if (capability !== 'image_rule') {
                throw new Error('Use an extension view or browser trigger for ' + capability + '. The on-page panel has isolated page access.');
            }
        }
    }
    return { ...spec, automation: spec.kind === 'recorder' ? automation : undefined, shortcut_key, capabilities, colors, ...validate_actions(spec, { ...PLACES, external: 'Website messages' }), layout, flow, field_label: spec.field_label || 'Text', field_type, choices };
}

/*
 * studio_action(code) -> source of the standalone action
 */
export function studio_action(code) {
    return 'async function run_action(input) {\n' + code + '\n}\n';
}

/*
 * compile_studio(source) -> portable project descriptor and unpacked extension files
 */
export function compile_studio(source) {
    const spec = validate_studio(source);
    const manifest = { manifest_version: 3, name: spec.name, version: release_version(spec.release || '1.0.0', spec.previous_release) };
    const access = new Map();
    const files = [];
    const entries = [];
    const has = function (place) { return spec.places.includes(place); };
    const add = function (path, text, role = 'asset') {
        files.push({ path, content: text });
        entries.push({ role, source: path, output: path });
    };
    const capabilities = package_capabilities(spec, manifest, access, add);
    const actions = actions_for(spec);
    const bindings = spec.bindings;
    const select = function (place) { return bindings[place] || PRIMARY_ACTION; };
    const label = function (id) {
        for (const action of actions) {
            if (id === action.id) {
                return action.label;
            }
        }
    };
    const sample = JSON.stringify({ name: spec.name, label: spec.label, sample: spec.sample, theme: spec.theme, colors: spec.colors, flow: spec.flow, layout: spec.layout, field_label: spec.field_label, field_type: spec.field_type, choices: spec.choices });
    let view = '';
    let worker = capabilities.worker;
    const view_actions = new Map();
    const recorder = spec.kind === 'recorder';
    if (recorder && has('panel')) {
        add('panel.html', SHELL);
        add('view.js', "'use strict';\n(" + mount_recorder_panel.toString() + ')();\n');
        add('view.css', VIEW_CSS + '\noutput{display:block}');
    }
    const worker_actions = new Set();
    for (const [place, placement] of Object.entries(PLACEMENTS)) {
        if (!recorder && has(place) && placement.view && placement.view !== 'content') {
            add(place + '.html', SHELL, placement.view);
            view_actions.set(place, { id: select(place), label: label(select(place)) });
        }
    }
    if (view_actions.size) {
        const action_ids = new Set();
        for (const action of view_actions.values()) {
            action_ids.add(action.id);
        }
        include_layout_actions(spec.layout, action_ids);
        view = component_bundle(spec.layout) + render_view.toString() + '\nconst spec = ' + sample + ';\nconst root = document.querySelector("main");\n' +
            'const placement = ' + JSON.stringify(Object.fromEntries(view_actions)) + '[location.pathname.slice(1, -5)];\n' +
            'spec.label = placement.label;\nconst run_action = function (input, id) { return dispatch_action(id || placement.id, input); };\n';
        if (has('popup') && has('panel')) {
            view += 'if (location.pathname === "/popup.html") { (' + side_panel_button.toString() + ')(); }\n';
        }
        if (spec.capabilities.includes('download')) {
            view += allow_download.toString() + '\nallow_download(document.body);\n';
        }
        if (has('options')) {
            access.set('storage', PLACEMENTS.options.access);
            view += 'chrome.storage.local.get("sample").then(function (saved) {\n' +
                'if (typeof saved.sample === "string") { spec.sample = saved.sample; }\n' +
                'render_view(root, spec, run_action, function (sample) { return chrome.storage.local.set({ sample }); }, function (show) {\n' +
                'chrome.storage.onChanged.addListener(function (changes, area) {\n' +
                'if (area === "local" && changes.sample && typeof changes.sample.newValue === "string") { show(changes.sample.newValue); }\n' +
                '});\n});\n});\n';
        } else {
            view += 'render_view(root, spec, run_action);\n';
        }
        if (has('panel') && spec.capabilities.includes('collection') && !has('shortcut')) {
            view += 'if (location.pathname === "/panel.html") { (' + mount_collection.toString() + ')(document.body); }\n';
        }
        add('view.js', "'use strict';\n" + action_bundle(active_actions(actions, action_ids)) + capabilities.client + view);
        add('view.css', VIEW_CSS + '\nbody{min-width:min(336px,100vw);margin:0}');
    }
    if (has('panel')) {
        access.set('sidePanel', PLACEMENTS.panel.access);
        manifest.side_panel = { default_path: 'panel.html' };
        if (!has('popup') && !has('toolbar')) {
            manifest.action = {};
            worker += 'chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);\n';
        }
        manifest.minimum_chrome_version = has('popup') ? '116' : '114';
    }
    if (has('newtab')) {
        manifest.chrome_url_overrides = { newtab: 'newtab.html' };
    }
    if (has('page')) {
        manifest.content_scripts = [{ matches: parse_scope_patterns(spec.scope), js: ['page.js'] }];
        if (recorder) {
            access.set('storage', 'Keep recorded steps locally and continue an explicitly configured page transition.');
            const automation = spec.automation;
            if (automation.device) {
                access.set('debugger', 'Emulate the recorder tab’s viewport and touch. Chrome prompts at installation.');
            }
            if (automation.companion) {
                const destination = new URL(automation.companion);
                const match = destination.protocol + '//' + destination.hostname + '/*';
                if (!manifest.content_scripts[0].matches.includes(match)) {
                    manifest.content_scripts[0].matches.push(match);
                }
            }
            worker += '(' + recorder_worker.toString() + ')(' + JSON.stringify(automation) + ', ' +
                (automation.device ? attach_device.toString() : 'null') + ', ' +
                (automation.companion ? attach_split.toString() : 'null') + ');\n';
        }
        const page_actions = new Set([select('page')]);
        if (!recorder) {
            include_layout_actions(spec.layout, page_actions);
        }
        const bundle = action_bundle(active_actions(actions, page_actions));
        const definition = recorder ? bundle + mount_recorder.toString() :
            bundle + component_bundle(spec.layout) + render_view.toString();
        const mount = recorder ?
            'mount_recorder(main, ' + RECORDER_STORE + ', ' + JSON.stringify(spec.name) + ', false, ' + has('panel') +
            ', function (input) { return dispatch_action(' + JSON.stringify(select('page')) + ', input); }, ' + JSON.stringify(spec.automation) + ');' :
            'render_view(main, { ...' + sample + ', label: ' + JSON.stringify(label(select('page'))) +
            ' }, function (input, id) { return dispatch_action(id || ' + JSON.stringify(select('page')) + ', input); });';
        add('page.js', "'use strict';\n(function () {\n" + definition +
            (recorder && spec.automation.companion ?
                '\n' + parse_scope_patterns.toString() +
                '\n' + parse_scope_patterns.toString() +
                '\nconst secondary = ' + JSON.stringify(spec.automation.companion) + ';\n' +
                'if (location.href !== secondary && !(' +
                recorder_scope_test.toString() + ')(' + JSON.stringify(spec.scope) + ', location)) { return; }\n' : '') +
            '\nconst host = document.createElement("moss-studio-view");\n' +
            'host.style.cssText = "all:initial!important;font:400 16px/1.45 system-ui,sans-serif!important;position:fixed!important;bottom:12px!important;right:12px!important;z-index:2147483647!important;width:min(22rem,90vw)!important";\n' +
            'const root = host.attachShadow({ mode: "closed" });\n' +
            'const style = document.createElement("style");\nstyle.textContent = ' +
            JSON.stringify(VIEW_CSS + 'main{border-radius:20px;box-shadow:0 8px 32px #10102426;max-height:calc(100vh - 84px);overflow:auto}button[aria-controls]{margin-bottom:8px}') +
            ';\nconst main = document.createElement("main");\nmain.id = "moss-panel";\n' +
            'const toggle = document.createElement("button");\n' +
            'toggle.type = "button";\ntoggle.textContent = "Hide panel";\n' +
            'toggle.setAttribute("aria-expanded", "true");\ntoggle.setAttribute("aria-controls", main.id);\n' +
            'toggle.addEventListener("click", function () {\nmain.hidden = !main.hidden;\n' +
            'toggle.textContent = main.hidden ? "Show panel" : "Hide panel";\n' +
            'toggle.setAttribute("aria-expanded", String(!main.hidden));\n});\nroot.append(style, toggle, main);\n' +
            mount + '\ndocument.documentElement.append(host);\n})();\n');
    }
    const direct_menu = has('menu') && spec.capabilities.includes('collection') && !has('shortcut') && !has('toolbar');
    if ((has('menu') && !direct_menu) || has('shortcut') || has('toolbar')) {
        access.set('activeTab', 'Access the current tab when you invoke an action.');
        access.set('scripting', 'Read selected text and show a result on the active page.');
        worker += page_dispatch.toString() + '\n';
    }
    if (direct_menu && has('panel') && !has('popup')) {
        worker += 'async function show_count() {\n' +
            '    const items = await studio_request("items");\n' +
            '    await chrome.action.setBadgeText({ text: items.length ? String(items.length) : "" });\n' +
            '    await chrome.action.setTitle({ title: items.length + " saved selections" });\n' +
            '}\nchrome.storage.onChanged.addListener(function (changes, area) {\n' +
            '    if (area === "local" && changes.studio_entries) { show_count(); }\n' +
            '});\nchrome.runtime.onStartup.addListener(show_count);\n';
    }
    if (has('menu')) {
        worker_actions.add(select('menu'));
        access.set('contextMenus', PLACEMENTS.menu.access);
        worker += 'chrome.runtime.onInstalled.addListener(function () { chrome.contextMenus.removeAll(function () {\n' +
            'chrome.contextMenus.create({ id: "studio-action", title: ' + JSON.stringify(label(select('menu'))) + ', contexts: ["selection"], documentUrlPatterns: ["http://*/*","https://*/*"] });\n}); });\n' +
            (direct_menu ?
                'chrome.contextMenus.onClicked.addListener(function (info) { if (info.menuItemId === "studio-action" && info.selectionText) { dispatch_action(' + JSON.stringify(select('menu')) + ', { text: info.selectionText }).catch(console.error); } });\n' :
                'chrome.contextMenus.onClicked.addListener(function (info, tab) { if (info.menuItemId === "studio-action") { page_dispatch(' + JSON.stringify(select('menu')) + ', tab, info.selectionText, true); } });\n');
    }
    if (has('shortcut')) {
        worker_actions.add(select('shortcut'));
        manifest.commands = { 'studio-action': { description: label(select('shortcut')) } };
        if (spec.shortcut_key) {
            manifest.commands['studio-action'].suggested_key = { default: spec.shortcut_key };
        }
        worker += 'chrome.commands.onCommand.addListener(function (command, tab) { if (command === "studio-action") { page_dispatch(' + JSON.stringify(select('shortcut')) + ', tab); } });\n';
    }
    if (has('toolbar')) {
        worker_actions.add(select('toolbar'));
        manifest.action = { default_title: label(select('toolbar')) };
        worker += 'chrome.action.onClicked.addListener(function (tab) { page_dispatch(' + JSON.stringify(select('toolbar')) + ', tab); });\n';
    }
    if (has('alarm')) {
        worker_actions.add(select('alarm'));
        access.set('alarms', PLACEMENTS.alarm.access);
        access.set('storage', 'Keep the most recent scheduled result locally.');
        worker += 'chrome.alarms.onAlarm.addListener(async function (alarm) {\n' +
            'if (alarm.name === "studio-action") {\ntry {\nconst value = await dispatch_action(' + JSON.stringify(select('alarm')) + ', { text: ' + JSON.stringify(spec.sample) +
            ' });\nawait chrome.storage.local.set({ studio_last_run: { at: Date.now(), value } });\n' +
            '} catch (error) { await chrome.storage.local.set({ studio_last_run: { at: Date.now(), error: String(error) } }); }\n}\n});\n' +
            'chrome.alarms.get("studio-action").then(function (alarm) { if (!alarm) { chrome.alarms.create("studio-action", { periodInMinutes: 15 }); } });\n';
    }
    if (spec.capabilities.includes('external')) {
        worker_actions.add(select('external'));
        const origin = new URL(spec.external_origin);
        manifest.externally_connectable = { ids: [], matches: ['https://' + origin.hostname + '/*'] };
        worker += external_listener(origin.origin, select('external'));
    }
    if (worker) {
        add('worker.js', "'use strict';\n" + action_bundle(active_actions(actions, worker_actions)) + worker, 'worker');
    }
    if (access.size) {
        manifest.permissions = [...access.keys()];
    }
    const project = validate_project({ version: 1, manifest, entries });
    const built = project_manifest(project);
    files.unshift({ path: 'manifest.json', content: JSON.stringify(built, null, 4) + '\n' });
    return { manifest: built, project, files, access, native_host: spec.capabilities.includes('native') ? spec.native_host : undefined };
}

/*
 * side_panel_button() -> open the project's actual Chrome side panel from the popup
 */
function side_panel_button() {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Open side panel';
    button.disabled = true;
    const status = document.createElement('output');
    status.setAttribute('role', 'status');
    chrome.windows.getCurrent().then(function (browser_window) {
        button.disabled = false;
        button.addEventListener('click', function () {
            chrome.sidePanel.open({ windowId: browser_window.id }).catch(function (error) {
                status.textContent = error.message;
            });
        });
    }).catch(function (error) {
        status.textContent = error.message;
    });
    document.body.append(button, status);
}

// Where an exported recorder keeps its steps.
export const RECORDER_STORE = '{ read: async function (key) { return (await chrome.storage.local.get(key))[key]; }, ' +
    'write: function (key, value) { return chrome.storage.local.set({ [key]: value }); }, ' +
    'remove: function (key) { return chrome.storage.local.remove(key); } }';

/*
 * recorder_scope_test(pattern, page) -> match the recorder's primary scope
 */
export function recorder_scope_test(pattern, page) {
    let patterns;
    try {
        patterns = parse_scope_patterns(pattern);
    } catch (error) {
        return false;
    }
    for (const entry of patterns) {
        const expected = /^([^:]+):\/\/([^/]+)(\/.*)$/.exec(entry);
        if (!expected || expected[1] + ':' !== page.protocol) {
            continue;
        }
        const host = expected[2];
        if (host === '*') {
            // Matches any hostname.
        } else if (host.startsWith('*.')) {
            if (page.hostname !== host.slice(2) && !page.hostname.endsWith(host.slice(1))) {
                continue;
            }
        } else if (page.hostname !== host) {
            continue;
        }
        const segments = expected[3].split('*');
        const quoted = [];
        for (const segment of segments) {
            quoted.push(segment.replace(/[-[\]{}()+?.,\\^$|#\s]/g, '\\$&'));
        }
        if (new RegExp('^' + quoted.join('.*') + '$').test(page.pathname + page.search)) {
            return true;
        }
    }
    return false;
}

/*
 * studio_userscript(source) -> an installable isolated .moss script for a page placement
 */
export function studio_userscript(source) {
    const spec = validate_studio(source);
    if (!spec.places.includes('page') || spec.kind === 'recorder' || spec.capabilities.length) {
        throw new Error('Export a standard On the page placement without standalone capabilities as .moss.');
    }
    const result = compile_studio({ ...spec, places: ['page'] });
    const name = spec.name.replace(/[\r\n\u2028\u2029]/g, ' ').trim();
    for (const file of result.files) {
        if (file.path === 'page.js') {
            const matches = [];
            for (const pattern of parse_scope_patterns(spec.scope)) {
                matches.push('// match: ' + pattern);
            }
            return '// ==Moss==\n// name: ' + name + '\n// version: 1.0.0\n// sandbox: isolated\n' +
                matches.join('\n') + '\n// noframes:\n// ==/Moss==\n\n' + file.content;
        }
    }
    throw new Error('The page placement did not produce a script.');
}

/*
 * include_layout_actions(layout, ids) -> include each visible extra-button handler
 */
function include_layout_actions(layout, ids) {
    for (const block of layout) {
        if (block.type === 'action_button') {
            ids.add(block.action);
        }
    }
}

/*
 * active_actions(actions, ids) -> action bodies used in the generated context
 */
function active_actions(actions, ids) {
    const out = [];
    for (const action of actions) {
        if (ids.has(action.id)) {
            out.push(action);
        }
    }
    return out;
}

/*
 * page_dispatch(id, tab, selection, require_selection) -> run a user-triggered action and announce its result
 */
async function page_dispatch(id, tab, selection, require_selection = false) {
    if (!tab || tab.id === undefined) {
        return;
    }
    try {
        const target = { tabId: tab.id };
        const [source] = await chrome.scripting.executeScript({
            target, func: function () { return String(window.getSelection()); },
        });
        const text = selection === undefined ? source.result : selection;
        const result = require_selection && !text.trim() ? 'Select some text first.' : await dispatch_action(id, { text });
        const destination = source.documentId ? { ...target, documentIds: [source.documentId] } : target;
        await chrome.scripting.executeScript({
            target: destination, args: [String(result)], func: function (message) {
                const host = document.createElement('moss-studio-toast');
                host.style.cssText = 'all:initial!important;position:fixed!important;bottom:16px!important;right:16px!important;z-index:2147483647!important';
                const shadow = host.attachShadow({ mode: 'closed' });
                const output = document.createElement('output');
                output.style.cssText = 'display:block;max-width:min(24rem,85vw);overflow-wrap:anywhere;background:#1c1c1e;color:white;padding:12px 16px;border-radius:12px;font:14px/1.4 system-ui,sans-serif';
                output.setAttribute('role', 'status');
                output.textContent = message;
                shadow.append(output);
                document.documentElement.append(host);
                setTimeout(function () { host.remove(); }, 3500);
            },
        });
    } catch (error) {
        console.error('Moss action could not run on this tab', error);
    }
}
