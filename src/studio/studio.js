'use strict';

import { compile_studio, DEFAULT_LAYOUT, PLACES, RECORDER_STARTER, render_view, STARTER, validate_studio, VIEW_CSS } from '../lib/studio.js';
import { mount_recorder } from '../lib/studio-recorder.js';
import { zip } from '../lib/zip.js';

const STORAGE = 'moss-studio-draft';
const LAYOUT_STORAGE = 'moss-studio-layouts';
const LAYOUT_FIELDS = ['layout', 'theme', 'field_label', 'field_type', 'choices'];
const FIELDS = ['name', 'label', 'field_label', 'field_type', 'theme', 'scope', 'code'];
const undo = [];
const redo = [];
let draft = validate_studio(structuredClone(STARTER));

/*
 * by_id(id) -> Studio control
 */
function by_id(id) {
    return document.getElementById(id);
}

/*
 * status(message) -> announce the latest result
 */
function status(message) {
    by_id('status').textContent = message;
}

/*
 * run_sample(code, input, check) -> result from the restricted runner
 */
function run_sample(code, input, check = false) {
    return new Promise(function (resolve, reject) {
        const channel = new MessageChannel();
        const timer = setTimeout(function () {
            channel.port1.close();
            reject(new Error('The action runner did not respond.'));
        }, 2200);
        channel.port1.onmessage = function (event) {
            clearTimeout(timer);
            channel.port1.close();
            if (event.data.ok) {
                resolve(event.data.result);
            } else {
                reject(new Error(event.data.result));
            }
        };
        document.querySelector('iframe').contentWindow.postMessage(
            { kind: 'moss-studio-action', code, input, check }, '*', [channel.port2],
        );
    });
}

/*
 * save_draft(next, sync) -> update the draft and preserve it locally
 */
function save_draft(next, sync = false, refresh_preview = true) {
    draft = next;
    try {
        localStorage.setItem(STORAGE, JSON.stringify(draft));
        status('');
    } catch (error) {
        status('Could not save this draft locally. Download the source to keep it.');
    }
    if (sync) {
        for (const field of FIELDS) {
            by_id(field).value = draft[field];
        }
        by_id('choices').value = draft.choices.join('\n');
    }
    refresh(refresh_preview);
}

/*
 * edit(patch, sync) -> record a reversible project edit
 */
function edit(patch, sync, refresh_preview) {
    undo.push(draft);
    if (undo.length > 80) {
        undo.shift();
    }
    redo.length = 0;
    save_draft({ ...draft, ...patch }, sync, refresh_preview);
}

/*
 * refresh() -> update available previews and browser access
 */
function refresh(refresh_preview = true) {
    const recorder = draft.kind === 'recorder';
    by_id('logic').hidden = recorder;
    by_id('layout').hidden = recorder;
    by_id('label').parentElement.hidden = recorder;
    by_id('field_label').parentElement.hidden = recorder;
    by_id('field_type').parentElement.hidden = recorder;
    by_id('choices-field').hidden = recorder || draft.field_type !== 'choice';
    by_id('theme').parentElement.hidden = recorder;
    for (const checkbox of by_id('places').querySelectorAll('input')) {
        checkbox.checked = draft.places.includes(checkbox.value);
        checkbox.disabled = recorder;
    }
    by_id('scope-field').hidden = !draft.places.includes('page');
    by_id('undo').disabled = undo.length === 0;
    by_id('redo').disabled = redo.length === 0;
    const select = by_id('preview-place');
    const previous = select.value;
    select.replaceChildren();
    for (const place of draft.places) {
        select.add(new Option(PLACES[place], place));
    }
    if (draft.places.includes(previous)) {
        select.value = previous;
    }
    if (refresh_preview) {
        render_components();
        render_preview();
    }
    const access = by_id('access');
    access.replaceChildren();
    try {
        const built = compile_studio(draft);
        const items = [...built.access.values()];
        if (draft.places.includes('page')) {
            items.push('Show the on-page panel on ' + draft.scope);
        }
        if (!items.length) {
            items.push('No site or browser permissions needed.');
        }
        for (const text of items) {
            const item = document.createElement('li');
            item.textContent = text;
            access.append(item);
        }
        by_id('export').disabled = false;
    } catch (error) {
        status(error.message);
        by_id('export').disabled = true;
    }
}

/*
 * render_components() -> edit, move or remove components by stable ID
 */
function render_components() {
    const list = by_id('components');
    const layout = draft.layout || DEFAULT_LAYOUT;
    const titles = { heading: 'Heading', field: 'Text field', button: 'Action button', result: 'Result', text: 'Text' };
    const focused = document.activeElement && document.activeElement.dataset.component;
    const focus_control = document.activeElement && document.activeElement.dataset.control;
    list.replaceChildren();
    by_id('add-heading').hidden = true;
    by_id('add-text').disabled = layout.length >= 24;
    let has_heading = false;
    for (let i = 0; i < layout.length; i++) {
        const block = layout[i];
        has_heading = has_heading || block.type === 'heading';
        const row = document.createElement('li');
        row.textContent = titles[block.type] + ' ';
        if (block.type === 'text') {
            const field = document.createElement('input');
            field.setAttribute('aria-label', 'Component text');
            field.maxLength = 500;
            field.value = block.text;
            field.addEventListener('change', function () {
                const next = draft.layout.slice();
                next[i] = { ...next[i], text: field.value };
                edit({ layout: next });
            });
            row.append(field);
        }
        for (const [direction, offset] of [['Move up', -1], ['Move down', 1], ['Remove', 0]]) {
            if ((offset === 0 && !['text', 'heading'].includes(block.type)) ||
                (offset !== 0 && (i + offset < 0 || i + offset >= layout.length))) {
                continue;
            }
            const button = document.createElement('button');
            button.textContent = direction;
            button.setAttribute('aria-label', direction + ' ' + titles[block.type]);
            button.dataset.component = block.id;
            button.dataset.control = direction;
            button.addEventListener('click', function () {
                const next = layout.slice();
                next.splice(i, 1);
                if (offset !== 0) {
                    next.splice(i + offset, 0, block);
                }
                edit({ layout: next });
                if (offset === 0) {
                    by_id('add-text').focus();
                }
            });
            row.append(button);
        }
        list.append(row);
    }
    by_id('add-heading').hidden = has_heading || layout.length >= 24;
    for (const button of list.querySelectorAll('button')) {
        if (button.dataset.component === focused && button.dataset.control === focus_control) {
            button.focus();
            break;
        }
    }
}

/*
 * render_preview() -> draw sample controls for the selected browser placement
 */
function render_preview() {
    const preview = by_id('preview');
    preview.dataset.place = by_id('preview-place').value;
    if (draft.kind === 'recorder') {
        preview.replaceChildren();
        const scope = document.createElement('div');
        preview.append(scope);
        let saved;
        mount_recorder(scope, {
            read: async function () { return saved; },
            write: async function (key, value) { saved = value; },
            remove: async function () { saved = null; },
        }, draft.name, true);
        return;
    }
    render_view(preview, draft, async function (input) {
        if (input.text !== draft.sample && input.text.length <= 4000) {
            undo.push(draft);
            redo.length = 0;
            draft = { ...draft, sample: input.text };
            try {
                localStorage.setItem(STORAGE, JSON.stringify(draft));
            } catch (error) {
                status('Could not save the sample locally.');
            }
            by_id('undo').disabled = false;
            by_id('redo').disabled = true;
        }
        return run_sample(by_id('code').value, input);
    });
}

/*
 * download(name, content, type) -> save generated source or extension locally
 */
function download(name, content, type) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
}

/*
 * export_draft() -> check syntax and download a standalone extension
 */
async function export_draft() {
    const button = by_id('export');
    button.disabled = true;
    const snapshot = { ...draft };
    for (const field of FIELDS) {
        snapshot[field] = by_id(field).value;
    }
    try {
        const built = compile_studio(snapshot);
        await run_sample(snapshot.code, { text: '' }, true);
        download('moss-extension.zip', zip(built.files, new Date(1980, 0, 1)), 'application/zip');
        status('Extension downloaded. Extract the ZIP and load its folder from chrome://extensions.');
    } catch (error) {
        status(error.message);
    } finally {
        try {
            validate_studio(draft);
            button.disabled = false;
        } catch (error) {
            button.disabled = true;
        }
    }
}

/*
 * install_layouts() -> save and reuse presentation without reusing project logic or permissions
 */
function install_layouts() {
    const select = by_id('saved-layout');
    const apply = by_id('apply-layout');
    let layouts = [];
    try {
        const list = JSON.parse(localStorage.getItem(LAYOUT_STORAGE) || '[]');
        if (Array.isArray(list)) {
            layouts = list.slice(0, 24);
        }
    } catch (error) {
        status('Saved layouts could not be read.');
    }

    /*
     * options(selected) -> refresh the saved layout selector
     */
    function options(selected = '') {
        select.replaceChildren(new Option('Choose a layout…', ''));
        for (let i = 0; i < layouts.length; i++) {
            select.add(new Option(layouts[i].name, String(i)));
        }
        select.value = selected;
        apply.disabled = selected === '';
    }

    options();
    select.addEventListener('change', function () { apply.disabled = select.value === ''; });
    by_id('save-layout').addEventListener('click', function () {
        try {
            const spec = validate_studio(draft);
            const entry = { name: spec.name };
            for (const field of LAYOUT_FIELDS) {
                entry[field] = spec[field];
            }
            const next = [entry];
            for (const saved of layouts) {
                if (saved.name !== entry.name && next.length < 24) {
                    next.push(saved);
                }
            }
            localStorage.setItem(LAYOUT_STORAGE, JSON.stringify(next));
            layouts = next;
            options('0');
            status('Layout saved.');
        } catch (error) {
            status('Could not save the layout. ' + error.message);
        }
    });
    apply.addEventListener('click', function () {
        try {
            const saved = layouts[Number(select.value)];
            const patch = {};
            for (const field of LAYOUT_FIELDS) {
                patch[field] = saved[field];
            }
            patch.layout = [];
            for (const block of saved.layout) {
                patch.layout.push({ ...block, id: crypto.randomUUID() });
            }
            edit(validate_studio({ ...draft, ...patch }), true);
            status('Layout applied.');
        } catch (error) {
            status('Could not apply this layout. ' + error.message);
        }
    });
}

/*
 * start() -> wire the local Studio editor
 */
function start() {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(VIEW_CSS);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    try {
        const saved = localStorage.getItem(STORAGE);
        if (saved) {
            draft = validate_studio(JSON.parse(saved));
        }
    } catch (error) {
        status('The saved draft could not be opened.');
    }
    for (const [place, title] of Object.entries(PLACES)) {
        const label = document.createElement('label');
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.value = place;
        checkbox.addEventListener('change', function () {
            const places = new Set(draft.places);
            if (checkbox.checked) {
                places.add(place);
            } else {
                places.delete(place);
            }
            if (!places.size) {
                checkbox.checked = true;
                status('Keep at least one placement.');
                return;
            }
            edit({ places: [...places] });
            if (checkbox.checked) {
                by_id('preview-place').value = place;
                render_preview();
            }
        });
        label.append(checkbox, title);
        by_id('places').append(label);
    }
    for (const field of FIELDS) {
        const control = by_id(field);
        control.value = draft[field];
        control.addEventListener('change', function () { edit({ [field]: control.value }, false, field !== 'code'); });
        if (field === 'code') {
            control.addEventListener('keydown', function (event) {
                if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
                    event.preventDefault();
                    control.blur();
                    by_id('preview').querySelector('form').requestSubmit();
                }
            });
        }
    }
    const choices_field = by_id('choices');
    choices_field.value = draft.choices.join('\n');
    choices_field.addEventListener('change', function () {
        const choices = [];
        for (const line of choices_field.value.split('\n')) {
            if (line.trim()) {
                choices.push(line.trim());
            }
        }
        edit({ choices });
    });
    by_id('starter').addEventListener('change', function (event) {
        const choice = event.target.value;
        const next = choice === 'recorder' ? RECORDER_STARTER : { ...STARTER, kind: undefined };
        if (choice === 'panel') {
            next.places = ['panel'];
            next.name = 'Text cleaner';
            next.label = 'Clean text';
            next.code = "return input.text.trim().replace(/\\s+/g, ' ');";
        } else if (choice === 'menu') {
            next.places = ['menu'];
        }
        edit(validate_studio(next), true);
        event.target.value = '';
    });
    by_id('add-text').addEventListener('click', function () {
        edit({ layout: [...draft.layout, { id: crypto.randomUUID(), type: 'text', text: 'Add a short instruction.' }] });
    });
    by_id('add-heading').addEventListener('click', function () {
        edit({ layout: [{ id: crypto.randomUUID(), type: 'heading' }, ...draft.layout] });
    });
    by_id('task').addEventListener('click', async function () {
        try {
            await navigator.clipboard.writeText('Edit the action in studio.json. It receives an object with a text field and returns text, a number or a boolean. Use synthetic input like hello moss. Validate with node tools/moss.js check studio.json and test the result in Studio.');
            status('Action task copied.');
        } catch (error) {
            status('Clipboard access was unavailable.');
        }
    });
    by_id('preview-place').addEventListener('change', render_preview);
    by_id('undo').addEventListener('click', function () {
        if (undo.length) {
            redo.push(draft);
            save_draft(undo.pop(), true);
        }
    });
    by_id('redo').addEventListener('click', function () {
        if (redo.length) {
            undo.push(draft);
            save_draft(redo.pop(), true);
        }
    });
    by_id('source').addEventListener('click', function () {
        download('studio.json', JSON.stringify(draft, null, 4) + '\n', 'application/json');
    });
    by_id('file').addEventListener('change', async function (event) {
        try {
            const file = event.target.files[0];
            if (file && file.size <= 150000) {
                edit(validate_studio(JSON.parse(await file.text())), true);
            } else if (file) {
                throw new Error('Source file exceeds 150 KB.');
            }
        } catch (error) {
            status(error.message);
        } finally {
            event.target.value = '';
        }
    });
    by_id('export').addEventListener('click', export_draft);
    install_layouts();
    refresh();
}

start();
