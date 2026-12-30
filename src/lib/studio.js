'use strict';

import { project_manifest, validate_project } from './project.js';
import { mount_recorder } from './studio-recorder.js';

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
    ...STARTER, name: 'Click recorder', kind: 'recorder', places: ['page'],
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
    'form.compact{gap:.4rem} form.spacious{gap:1.2rem} output{min-height:1.5em}',
].join('\n');

/*
 * render_view(root, spec, run, save) -> render the action form in a document or shadow root
 */
export function render_view(root, spec, run, save, subscribe) {
    const form = document.createElement('form');
    form.className = spec.theme;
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
    const controls = { heading, field: label, button, result };
    for (const block of spec.layout) {
        if (block.type === 'text') {
            const paragraph = document.createElement('p');
            paragraph.textContent = block.text;
            form.append(paragraph);
        } else {
            form.append(controls[block.type]);
        }
    }
    root.replaceChildren(form);
    form.addEventListener('submit', async function (event) {
        event.preventDefault();
        button.disabled = true;
        result.textContent = 'Running…';
        try {
            const text = field_type === 'toggle' ? String(input.checked) : input.value;
            const value = await run({ text });
            if (!['string', 'number', 'boolean'].includes(typeof value)) {
                throw new Error('Return text, a number or a boolean.');
            }
            result.textContent = String(value);
            if (save) {
                await save(text);
            }
        } catch (error) {
            result.textContent = error.message || String(error);
        } finally {
            button.disabled = false;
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
    if (spec.kind !== undefined && (spec.kind !== 'recorder' || spec.places.length !== 1 || spec.places[0] !== 'page')) {
        throw new Error('The click recorder runs on the page. Choose one site match.');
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
    const layout = spec.layout === undefined ? DEFAULT_LAYOUT : spec.layout;
    if (!Array.isArray(layout) || layout.length > 24) {
        throw new Error('layout: use up to 24 components.');
    }
    const ids = new Set();
    const types = new Set();
    for (let i = 0; i < layout.length; i++) {
        const block = layout[i];
        const path = 'layout[' + i + ']';
        if (!block || typeof block.id !== 'string' || !/^[a-z0-9_-]{1,48}$/.test(block.id) || ids.has(block.id)) {
            throw new Error(path + '.id: use a unique component ID.');
        }
        ids.add(block.id);
        if (block.type === 'text') {
            if (typeof block.text !== 'string' || block.text.length > 500) {
                throw new Error(path + '.text: use up to 500 characters.');
            }
        } else if (!['heading', 'field', 'button', 'result'].includes(block.type) || types.has(block.type)) {
            throw new Error(path + '.type: use a supported component only once.');
        }
        types.add(block.type);
    }
    for (const type of ['field', 'button', 'result']) {
        if (!types.has(type)) {
            throw new Error('layout: add a ' + type + ' component.');
        }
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
    return { ...spec, layout, field_label: spec.field_label || 'Text', field_type, choices };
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
    const sample = JSON.stringify({ name: spec.name, label: spec.label, sample: spec.sample, theme: spec.theme, layout: spec.layout, field_label: spec.field_label, field_type: spec.field_type, choices: spec.choices });
    let view = '';
    let worker = '';
    for (const place of VISUAL) {
        if (has(place) && place !== 'page') {
            add(place + '.html', SHELL, ['popup', 'options'].includes(place) ? place : 'asset');
            view = render_view.toString() + '\nconst spec = ' + sample + ';\nconst root = document.querySelector("main");\n';
        }
    }
    if (view) {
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
        add('view.js', "'use strict';\n" + studio_action(spec.code) + view);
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
        const recorder = spec.kind === 'recorder';
        if (recorder) {
            access.set('storage', 'Keep recorded click positions and delays locally.');
        }
        const definition = recorder ? mount_recorder.toString() : studio_action(spec.code) + render_view.toString();
        const mount = recorder ?
            'mount_recorder(main, { read: async function (key) { return (await chrome.storage.local.get(key))[key]; }, ' +
            'write: function (key, value) { return chrome.storage.local.set({ [key]: value }); }, ' +
            'remove: function (key) { return chrome.storage.local.remove(key); } }, ' + JSON.stringify(spec.name) + ');' :
            'render_view(main, ' + sample + ', run_action);';
        add('page.js', "'use strict';\n(function () {\n" + definition +
            '\nconst host = document.createElement("moss-studio-view");\n' +
            'host.style.cssText = "all:initial!important;position:fixed!important;bottom:12px!important;right:12px!important;z-index:2147483647!important;width:min(22rem,90vw)!important";\n' +
            'const root = host.attachShadow({ mode: "closed" });\n' +
            'const style = document.createElement("style");\nstyle.textContent = ' +
            JSON.stringify(VIEW_CSS + 'main{border-radius:12px;background:Canvas;color:CanvasText;border:1px solid GrayText}') +
            ';\nconst main = document.createElement("main");\nroot.append(style, main);\n' +
            mount + '\ndocument.documentElement.append(host);\n})();\n');
    }
    if (has('menu') || has('shortcut') || has('toolbar')) {
        access.set('activeTab', 'Access the current tab when you invoke an action.');
        access.set('scripting', 'Read selected text and show a result on the active page.');
        worker += page_dispatch.toString() + '\n';
    }
    if (has('menu')) {
        access.set('contextMenus', 'Show an action when text is selected.');
        worker += 'chrome.runtime.onInstalled.addListener(function () { chrome.contextMenus.removeAll(function () {\n' +
            'chrome.contextMenus.create({ id: "studio-action", title: ' + JSON.stringify(spec.label) + ', contexts: ["selection"], documentUrlPatterns: ["http://*/*","https://*/*"] });\n}); });\n' +
            'chrome.contextMenus.onClicked.addListener(function (info, tab) { if (info.menuItemId === "studio-action") { page_dispatch(tab, info.selectionText); } });\n';
    }
    if (has('shortcut')) {
        manifest.commands = { 'studio-action': { description: spec.label } };
        worker += 'chrome.commands.onCommand.addListener(function (command, tab) { if (command === "studio-action") { page_dispatch(tab); } });\n';
    }
    if (has('toolbar')) {
        manifest.action = { default_title: spec.label };
        worker += 'chrome.action.onClicked.addListener(function (tab) { page_dispatch(tab); });\n';
    }
    if (has('alarm')) {
        access.set('alarms', 'Run the action every 15 minutes.');
        access.set('storage', 'Keep the most recent scheduled result locally.');
        worker += 'chrome.alarms.onAlarm.addListener(async function (alarm) {\n' +
            'if (alarm.name === "studio-action") {\ntry {\nconst value = await run_action({ text: ' + JSON.stringify(spec.sample) +
            ' });\nawait chrome.storage.local.set({ studio_last_run: { at: Date.now(), value } });\n' +
            '} catch (error) { await chrome.storage.local.set({ studio_last_run: { at: Date.now(), error: String(error) } }); }\n}\n});\n' +
            'chrome.alarms.get("studio-action").then(function (alarm) { if (!alarm) { chrome.alarms.create("studio-action", { periodInMinutes: 15 }); } });\n';
    }
    if (worker) {
        add('worker.js', "'use strict';\n" + studio_action(spec.code) + worker, 'worker');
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
 * page_dispatch(tab, selection) -> run a user-triggered action and announce its result
 */
async function page_dispatch(tab, selection) {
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
        const result = await run_action({ text });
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
