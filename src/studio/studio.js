'use strict';

import { compile_studio, PLACES, render_view, STARTER, validate_studio, VIEW_CSS } from '../lib/studio.js';
import { zip } from '../lib/zip.js';

const STORAGE = 'moss-studio-draft';
const FIELDS = ['name', 'label', 'theme', 'scope', 'code'];
const undo = [];
const redo = [];
let draft = structuredClone(STARTER);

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
    for (const checkbox of by_id('places').querySelectorAll('input')) {
        checkbox.checked = draft.places.includes(checkbox.value);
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
 * render_preview() -> draw sample controls for the selected browser placement
 */
function render_preview() {
    const preview = by_id('preview');
    preview.dataset.place = by_id('preview-place').value;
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
    refresh();
}

start();
