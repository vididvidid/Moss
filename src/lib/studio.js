'use strict';

import { project_manifest, validate_project } from './project.js';
import { action_bundle, actions_for, PRIMARY_ACTION, validate_actions } from './studio-actions.js';
import { render_block, validate_layout } from './studio-components.js';
import { allow_download, external_listener, package_capabilities, validate_capabilities } from './studio-capabilities.js';
import { mount_recorder } from './studio-recorder.js';
import { attach_device } from './automation-device.js';
import { attach_split } from './automation-split.js';
import { recorder_worker } from './studio-recorder-worker.js';
import { mount_recorder_panel } from './studio-recorder-panel.js';

export const PLACES = {
    popup: 'Toolbar popup',
    panel: 'Side panel',
    menu: 'Right-click menu',
    page: 'On the page',
    options: 'Settings page',
    newtab: 'New tab',
    shortcut: 'Keyboard shortcut',
    toolbar: 'Toolbar click',
    alarm: 'Scheduled task',
};

export const STARTER = {
    version: 1,
    name: 'Word counter',
    label: 'Count words',
    places: ['popup'],
    sample: 'hello moss',
    scope: 'http://localhost/*',
    theme: 'system',
    code: "const text = input.text.trim();\nconst count = text === '' ? 0 : text.split(/\\s+/).length;\nreturn count === 1 ? '1 word' : count + ' words';",
};

export const DEFAULT_LAYOUT = [
    { id: 'heading', type: 'heading' },
    { id: 'field', type: 'field' },
    { id: 'action', type: 'button' },
    { id: 'result', type: 'result' },
];

export const RECORDER_STARTER = {
    ...STARTER, name: 'Click recorder', kind: 'recorder', places: ['page'], code: 'return true;',
};

const VISUAL = ['popup', 'panel', 'options', 'newtab', 'page'];
const SHELL = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Moss extension</title><link rel="stylesheet" href="view.css"><main></main><script src="view.js"></script></html>';

export const VIEW_CSS = [
    ':host,:root{color-scheme:light dark;font:15px/1.5 system-ui;--accent:light-dark(#215a40,#a9dabb)}',
    '*{box-sizing:border-box} main{max-width:40rem;margin:auto;padding:1.25rem}',
    'form{display:grid;gap:.75rem;overflow-wrap:anywhere} h1{font-size:1.35rem;margin:0}',
    'label{display:grid;gap:.35rem} input,button,textarea,select{font:inherit;min-width:0;padding:.55rem .75rem;border:1px solid GrayText;border-radius:.55rem}',
    'textarea{resize:vertical;width:100%} button{background:var(--accent);color:light-dark(white,#143623);font-weight:600;cursor:pointer;border-color:transparent}',
    ':focus-visible{outline:2px solid var(--accent);outline-offset:3px}',
    '.studio-form[data-colors=light]{color-scheme:light} .studio-form[data-colors=dark]{color-scheme:dark}',
    '.studio-form[data-colors]:not([data-colors=system]){background:Canvas;color:CanvasText;padding:.55rem;border-radius:.55rem}',
    '.studio-form.row{grid-template-columns:repeat(auto-fit,minmax(min(100%,9rem),1fr));align-items:end}',
    '.studio-form.row :is(h1,output,progress,.studio-section){grid-column:1/-1}',
    '.studio-section,.studio-note{padding:.6rem .8rem;border:1px solid GrayText;border-radius:.55rem}',
    '.studio-form :is(h2,p,ul){margin:.25rem 0} .studio-form dialog{max-width:min(30rem,90vw);border:1px solid GrayText;border-radius:.7rem}',
    '.studio-form [data-toast]{padding:.6rem .8rem;border-radius:.55rem;background:var(--accent);color:light-dark(white,#143623)}',
    '.studio-form dialog::backdrop{background:#17281fb3}',
    'form.compact{gap:.4rem} form.spacious{gap:1.2rem} output{min-height:1.5em}',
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
        form.append(Object.hasOwn(controls, block.type) ? controls[block.type] : render_block(block));
    }
    root.replaceChildren(form, status);
    const confirm = form.querySelector('[data-confirm]');
    const toast = form.querySelector('[data-toast]');
    let toast_timer;
    let confirmed = false;
    if (confirm) {
        confirm.addEventListener('close', function () {
            button.focus();
            if (confirm.returnValue === 'confirm') {
                confirmed = true;
                form.requestSubmit(button);
            }
        });
    }
    form.addEventListener('submit', async function (event) {
        event.preventDefault();
        if (button.disabled || (confirm && confirm.open)) {
            return;
        }
        if (confirm && !confirmed) {
            confirm.returnValue = '';
            confirm.showModal();
            return;
        }
        confirmed = false;
        button.disabled = true;
        for (const progress of form.querySelectorAll('progress')) {
            progress.hidden = false;
        }
        status.hidden = false;
        status.textContent = 'Running…';
        try {
            const text = field_type === 'toggle' ? String(input.checked) : input.value;
            const value = await run({ text });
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
            button.disabled = false;
            for (const progress of form.querySelectorAll('progress')) {
                progress.hidden = true;
            }
        }
    });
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
    if (spec.places.includes('page') && (typeof spec.scope !== 'string' || !/^https?:\/\/(\*\.)?[a-z0-9][a-z0-9.-]*(\/[^\s]*)$/i.test(spec.scope))) {
        throw new Error('scope: enter one HTTP or HTTPS match pattern, such as http://localhost/*. Omit the port.');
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
    const manifest = { manifest_version: 3, name: spec.name, version: '1.0.0' };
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
        add('view.css', VIEW_CSS + '\nbutton{margin:.45rem .35rem .45rem 0} output{display:block}');
    }
    const worker_actions = new Set();
    for (const place of VISUAL) {
        if (!recorder && has(place) && place !== 'page') {
            add(place + '.html', SHELL, ['popup', 'options'].includes(place) ? place : 'asset');
            view_actions.set(place, { id: select(place), label: label(select(place)) });
        }
    }
    if (view_actions.size) {
        const action_ids = new Set();
        for (const action of view_actions.values()) {
            action_ids.add(action.id);
        }
        view = render_block.toString() + '\n' + render_view.toString() + '\nconst spec = ' + sample + ';\nconst root = document.querySelector("main");\n' +
            'const placement = ' + JSON.stringify(Object.fromEntries(view_actions)) + '[location.pathname.slice(1, -5)];\n' +
            'spec.label = placement.label;\nconst run_action = function (input) { return dispatch_action(placement.id, input); };\n';
        if (spec.capabilities.includes('download')) {
            view += allow_download.toString() + '\nallow_download(document.body);\n';
        }
        if (has('options')) {
            access.set('storage', 'Save the text field across extension views.');
            view += 'chrome.storage.local.get("sample").then(function (saved) {\n' +
                'if (typeof saved.sample === "string") { spec.sample = saved.sample; }\n' +
                'render_view(root, spec, run_action, function (sample) { return chrome.storage.local.set({ sample }); }, function (show) {\n' +
                'chrome.storage.onChanged.addListener(function (changes, area) {\n' +
                'if (area === "local" && changes.sample && typeof changes.sample.newValue === "string") { show(changes.sample.newValue); }\n' +
                '});\n});\n});\n';
        } else {
            view += 'render_view(root, spec, run_action);\n';
        }
        add('view.js', "'use strict';\n" + action_bundle(active_actions(actions, action_ids)) + capabilities.client + view);
        add('view.css', VIEW_CSS + '\nbody{min-width:min(18rem,95vw);margin:0}');
    }
    if (has('panel')) {
        access.set('sidePanel', 'Open the browser side panel.');
        manifest.side_panel = { default_path: 'panel.html' };
        if (!has('popup') && !has('toolbar')) {
            manifest.action = {};
            worker += 'chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);\n';
        }
        manifest.minimum_chrome_version = '114';
    }
    if (has('newtab')) {
        manifest.chrome_url_overrides = { newtab: 'newtab.html' };
    }
    if (has('page')) {
        manifest.content_scripts = [{ matches: [spec.scope], js: ['page.js'] }];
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
        const definition = recorder ?
            action_bundle(active_actions(actions, new Set([select('page')]))) + mount_recorder.toString() : action_bundle(active_actions(actions, new Set([select('page')]))) + render_block.toString() + '\n' + render_view.toString();
        const mount = recorder ?
            'mount_recorder(main, { read: async function (key) { return (await chrome.storage.local.get(key))[key]; }, ' +
            'write: function (key, value) { return chrome.storage.local.set({ [key]: value }); }, ' +
            'remove: function (key) { return chrome.storage.local.remove(key); } }, ' + JSON.stringify(spec.name) + ', false, ' + has('panel') +
            ', function (input) { return dispatch_action(' + JSON.stringify(select('page')) + ', input); }, ' + JSON.stringify(spec.automation) + ');' :
            'render_view(main, { ...' + sample + ', label: ' + JSON.stringify(label(select('page'))) +
            ' }, function (input) { return dispatch_action(' + JSON.stringify(select('page')) + ', input); });';
        add('page.js', "'use strict';\n(function () {\n" + definition +
            (recorder && spec.automation.companion ?
                '\nconst secondary = ' + JSON.stringify(spec.automation.companion) + ';\n' +
                'if (location.origin === new URL(secondary).origin && location.href !== secondary && !(' +
                recorder_scope_test.toString() + ')(' + JSON.stringify(spec.scope) + ', location)) { return; }\n' : '') +
            '\nconst host = document.createElement("moss-studio-view");\n' +
            'host.style.cssText = "all:initial!important;position:fixed!important;bottom:12px!important;right:12px!important;z-index:2147483647!important;width:min(22rem,90vw)!important";\n' +
            'const root = host.attachShadow({ mode: "closed" });\n' +
            'const style = document.createElement("style");\nstyle.textContent = ' +
            JSON.stringify(VIEW_CSS + 'main{border-radius:12px;background:Canvas;color:CanvasText;border:1px solid GrayText}') +
            ';\nconst main = document.createElement("main");\nmain.id = "moss-panel";\n' +
            'const toggle = document.createElement("button");\n' +
            'toggle.type = "button";\ntoggle.textContent = "Hide panel";\n' +
            'toggle.setAttribute("aria-expanded", "true");\ntoggle.setAttribute("aria-controls", main.id);\n' +
            'toggle.addEventListener("click", function () {\nmain.hidden = !main.hidden;\n' +
            'toggle.textContent = main.hidden ? "Show panel" : "Hide panel";\n' +
            'toggle.setAttribute("aria-expanded", String(!main.hidden));\n});\nroot.append(style, toggle, main);\n' +
            mount + '\ndocument.documentElement.append(host);\n})();\n');
    }
    if (has('menu') || has('shortcut') || has('toolbar')) {
        access.set('activeTab', 'Access the current tab when you invoke an action.');
        access.set('scripting', 'Read selected text and show a result on the active page.');
        worker += page_dispatch.toString() + '\n';
    }
    if (has('menu')) {
        worker_actions.add(select('menu'));
        access.set('contextMenus', 'Show an action when text is selected.');
        worker += 'chrome.runtime.onInstalled.addListener(function () { chrome.contextMenus.removeAll(function () {\n' +
            'chrome.contextMenus.create({ id: "studio-action", title: ' + JSON.stringify(label(select('menu'))) + ', contexts: ["selection"], documentUrlPatterns: ["http://*/*","https://*/*"] });\n}); });\n' +
            'chrome.contextMenus.onClicked.addListener(function (info, tab) { if (info.menuItemId === "studio-action") { page_dispatch(' + JSON.stringify(select('menu')) + ', tab, info.selectionText); } });\n';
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
        access.set('alarms', 'Run the action every 15 minutes.');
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
    return { manifest: built, project, files, access };
}

/*
 * recorder_scope_test(pattern, page) -> match the recorder's primary scope
 */
function recorder_scope_test(pattern, page) {
    const expected = /^([^:]+):\/\/([^/]+)(\/.*)$/.exec(pattern);
    if (!expected || expected[1] + ':' !== page.protocol) {
        return false;
    }
    const host = expected[2];
    if (host.startsWith('*.')) {
        if (page.hostname !== host.slice(2) && !page.hostname.endsWith(host.slice(1))) {
            return false;
        }
    } else if (page.hostname !== host) {
        return false;
    }
    const segments = expected[3].split('*');
    const quoted = [];
    for (const segment of segments) {
        quoted.push(segment.replace(/[-[\]{}()+?.,\\^$|#\s]/g, '\\$&'));
    }
    return new RegExp('^' + quoted.join('.*') + '$').test(page.pathname + page.search);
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
            return '// ==Moss==\n// name: ' + name + '\n// version: 1.0.0\n// sandbox: isolated\n' +
                '// match: ' + spec.scope + '\n// noframes:\n// ==/Moss==\n\n' + file.content;
        }
    }
    throw new Error('The page placement did not produce a script.');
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
 * page_dispatch(id, tab, selection) -> run a user-triggered action and announce its result
 */
async function page_dispatch(id, tab, selection) {
    if (!tab || tab.id === undefined) {
        return;
    }
    try {
        const target = { tabId: tab.id };
        let text = selection;
        if (text === undefined) {
            const results = await chrome.scripting.executeScript({
                target, func: function () { return String(window.getSelection()); },
            });
            text = results[0].result;
        }
        const result = await dispatch_action(id, { text });
        await chrome.scripting.executeScript({
            target, args: [String(result)], func: function (message) {
                const output = document.createElement('output');
                output.style.cssText = 'all:initial!important;position:fixed!important;bottom:16px!important;right:16px!important;background:#213c2d!important;color:white!important;padding:12px!important;z-index:2147483647!important';
                output.setAttribute('role', 'status');
                output.textContent = message;
                document.documentElement.append(output);
                setTimeout(function () { output.remove(); }, 3500);
            },
        });
    } catch (error) {
        console.error('Moss action could not run on this tab', error);
    }
}
