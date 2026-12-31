'use strict';
/*
 * Bring in an extension someone else made: a userscript file, a link, a gist or a GitHub folder.
 */
import { fetch_text, list_repo_scripts, parse_source_url } from '../lib/github.js';
import { MISSING_HEADER, parse_meta } from '../lib/meta.js';
import * as store from '../lib/store.js';
import { source_create } from '../lib/updater.js';
import { $, app, every_select, h, hooks, toast } from '../workspace/common.js';

const importer = { items: [] };

/*
 * open_in_studio(id) — edit an extension in the one place that edits them
 */
function open_in_studio(id) {
    location.href = '../studio/script.html?id=' + encodeURIComponent(id);
}

/*
 * open_import() — reset and show the import dialog
 */
export function open_import() {
    importer.items = [];
    $('im-url').value = '';
    $('im-results').replaceChildren();
    $('im-error').textContent = '';
    $('im-go').disabled = true;
    $('im-update-row').hidden = true;
    $('im-auto').checked = app.settings['update.auto_by_default'];
    const select_el = every_select(app.settings['update.every'], function () {});
    select_el.id = 'im-every';
    $('im-every').replaceWith(select_el);
    $('import-dialog').showModal();
    $('im-url').focus();
}

/*
 * pick_row(item) -> one row of the import list
 */
export function pick_row(item) {
    let title = h('strong', null, item.path || item.label);
    if (item.meta) {
        title = h('strong', null, item.meta.name, ' ',
            h('span', { class: 'hint' }, `v${item.meta.version}`), ' ',
            h('span', { class: `chip ${item.meta.sandbox}` }, item.meta.sandbox));
    }
    return h('label', { class: `pick${item.code ? '' : ' disabled'}` },
        h('input', {
            type: 'checkbox',
            checked: item.checked,
            disabled: !item.code,
            on_change: function (event) {
                item.checked = event.target.checked;
                render_picks();
            },
        }),
        h('div', { class: 'what' },
            title,
            item.meta && item.meta.description ? h('div', null, item.meta.description) : null,
            item.error ? h('div', { class: 'error' }, item.error) : null,
            h('div', { class: 'path' }, item.path || item.label)));
}

/*
 * render_picks() — redraw the import list and its buttons
 */
export function render_picks() {
    let picked = 0;
    let any_code = false;
    const rows = [];
    for (const item of importer.items) {
        if (item.checked) {
            picked++;
        }
        if (item.code) {
            any_code = true;
        }
        rows.push(pick_row(item));
    }
    $('im-go').disabled = picked === 0;
    $('im-go').textContent = picked > 1 ? `Import ${picked} extensions` : 'Import';
    $('im-update-row').hidden = !any_code;
    $('im-results').replaceChildren(h('div', { class: 'pick-list' }, rows));
}

/*
 * already_imported(url) -> true if a script already tracks this source URL
 */
export function already_imported(url) {
    for (const id of Object.keys(app.scripts)) {
        const src = app.scripts[id].source;
        if (src && src.url === url) {
            return true;
        }
    }
    return false;
}

/*
 * fetch_item(file, token) -> struct import_item for one candidate file
 */
export async function fetch_item(file, token) {
    try {
        const code = await fetch_text(file.url, { token: token });
        const parsed = parse_meta(code);
        if (parsed.errors.indexOf(MISSING_HEADER) >= 0) {
            return Object.assign({}, file, { error: 'Not a script (no "// ==UserScript==" or "// ==Moss==" header).' });
        }
        const dup = already_imported(file.url);
        return Object.assign({}, file, {
            code: code,
            meta: parsed.meta,
            checked: !dup,
            error: dup ? 'Already imported — use ↻ Update on it instead.' : null,
        });
    } catch (e) {
        return Object.assign({}, file, { error: e.message });
    }
}

/*
 * lookup() — resolve the pasted link into a list of importable scripts
 */
export async function lookup() {
    $('im-error').textContent = '';
    $('im-results').replaceChildren(h('p', { class: 'hint' }, 'Looking…'));
    const token = app.settings['github.token'];
    try {
        const link = parse_source_url($('im-url').value);
        let files = [];
        if (link.type === 'repo') {
            for (const f of await list_repo_scripts(link, { token: token })) {
                files.push(Object.assign({}, f, { label: `${link.owner}/${link.repo}/${f.path}` }));
            }
            if (files.length === 0) {
                throw new Error(`No .js or .moss files in ${link.owner}/${link.repo}${link.dir ? `/${link.dir}` : ''}.`);
            }
            if (files.length > 60) {
                throw new Error(`${files.length} script files found — link to a folder (…/tree/main/folder) to narrow it down.`);
            }
        } else {
            files = [{ url: link.url, label: link.label }];
        }
        const pending = [];
        for (const f of files) {
            pending.push(fetch_item(f, token));
        }
        importer.items = await Promise.all(pending);
        importer.items.sort(function (a, b) {
            return Number(!!b.code) - Number(!!a.code);
        });
        render_picks();
    } catch (e) {
        $('im-results').replaceChildren();
        $('im-error').textContent = e.message;
    }
}

/*
 * import_picked() — store every ticked script, linked to its source
 */
export async function import_picked() {
    const picked = [];
    for (const item of importer.items) {
        if (item.checked && item.code) {
            picked.push(item);
        }
    }
    const auto = $('im-auto').checked;
    const every = Number($('im-every').value);
    let last = null;
    for (const item of picked) {
        const source = Object.assign(await source_create(item.url, item.label, item.code, app.settings), { auto: auto, every: every });
        last = await store.put_script({ id: store.new_id(), code: item.code, enabled: false, source: source, created_at: Date.now() });
        app.scripts[last.id] = last;
        await store.record_update(last.id, { status: 'current', error: null });
    }
    $('import-dialog').close();
    if (picked.length === 1) {
        open_in_studio(last.id);
        return;
    }
    hooks.changed();
    toast(`Imported ${picked.length} extensions. They stay off until you switch them on.`);
}

/*
 * import_code(code, name) -> the new script from a local file, or null
 */
export async function import_code(code, name) {
    const parsed = parse_meta(code);
    if (parsed.errors.indexOf(MISSING_HEADER) >= 0) {
        toast(`${name || 'That file'} has no "// ==UserScript==" or "// ==Moss==" header.`, 'error');
        return null;
    }
    const s = await store.put_script({ id: store.new_id(), code: code, enabled: false, created_at: Date.now() });
    app.scripts[s.id] = s;
    return s;
}

/*
 * import_files(files) — add every chosen file; a single one opens in Studio
 */
export async function import_files(files) {
    let count = 0;
    let last = null;
    for (const file of files) {
        const s = await import_code(await file.text(), file.name);
        if (s !== null) {
            count++;
            last = s;
        }
    }
    if (files.length === 1 && last !== null) {
        open_in_studio(last.id);
        return;
    }
    hooks.changed();
    if (files.length > 1) {
        toast(`Imported ${count} of ${files.length} files. They stay off until you switch them on.`);
    }
}
