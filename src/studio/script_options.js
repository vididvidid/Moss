'use strict';
/*
 * Studio's Advanced tab: per-extension overrides, and where the code updates from.
 */
import { pick_file, read_file, remove_handle, save_handle } from '../lib/local_files.js';
import { parse_source_url } from '../lib/github.js';
import { parse_meta } from '../lib/meta.js';
import { missing_permissions } from '../lib/permissions.js';
import { SCRIPT_OPTIONS } from '../lib/settings.js';
import { plan } from '../lib/bundler.js';
import * as store from '../lib/store.js';
import { apply_update, check_for_update, header_source, source_create } from '../lib/updater.js';
import { FEATURES } from '../shared/features.js';
import { $, app, current, every_select, h, hooks, schema_input, sources, toast, value_or } from '../workspace/common.js';
import { apply_local_text, is_local, reload_local } from '../workspace/local_watch.js';
import { refresh_problems, render_toolbar, select } from './script.js';

/*
 * patch_source(change) — update (or with null, remove) the selected script's source
 */
export async function patch_source(change) {
    const s = current();
    const source = change === null ? null : Object.assign({}, s.source, change);
    app.scripts[s.id] = await store.patch_script(s.id, { source: source });
    toast('Saved');
    render_options();
    render_toolbar();
}

/*
 * link_source(input) — link the selected script to a GitHub file or URL
 */
export async function link_source(input) {
    try {
        const link = parse_source_url(input.value);
        if (link.type !== 'file') {
            throw new Error('Link to a single file, not a repository or folder.');
        }
        // The current code counts as "fetched", so local edits made from now on are detected.
        await patch_source(await source_create(link.url, link.label, current().code, app.settings));
    } catch (e) {
        toast(e.message, 'error');
    }
}

/*
 * link_local_file() — link the selected script to a file chosen with the file picker
 */
export async function link_local_file() {
    let handle;
    try {
        handle = await pick_file(); // first await: keeps the user gesture
    } catch (e) {
        return; // picker cancelled
    }
    const s = current();
    const file = await read_file(handle);
    if (!confirm(`Replace "${parse_meta(s.code).meta.name}" with the contents of ${handle.name}? From now on it reloads whenever the file is saved (while a Moss page is open).`)) {
        return;
    }
    await save_handle(s.id, handle);
    const source = { kind: 'local', url: `local:${handle.name}`, label: `${handle.name} (file on this computer)`, hash: '', auto: true, every: 0 };
    app.scripts[s.id] = Object.assign({}, s, { source: source });
    app.local[s.id] = { modified: file.modified, error: null };
    await apply_local_text(app.scripts[s.id], file.text);
    toast(`Linked to ${handle.name} — save the file to reload the extension`);
}

/*
 * update_status_text(u) -> one line describing the last update check
 */
export function update_status_text(u) {
    if (!u) {
        return 'never checked';
    }
    const words = {
        'current': 'up to date',
        'updated': `updated${u.version ? ` to v${u.version}` : ''}`,
        'local-changes': 'newer version available, but you edited this extension here — use ↻ Update',
        'not-newer': 'source changed but @version did not go up',
        'new-access': 'a newer version waits for your yes. Press ↻ Update now',
        'error': 'failed',
    };
    const what = value_or(words[u.status], u.status);
    return `${what} · checked ${new Date(u.checked_at).toLocaleString()}`;
}

/*
 * source_box(s) -> the "Source" box at the top of a script's Advanced tab
 */
export function source_box(s) {
    const src = s.source;
    const from_header = header_source(s, app.settings);
    if (!src && from_header !== null) {
        return h('div', { class: 'source-box' },
            h('h3', null, 'Source'),
            h('div', { class: 'row' }, h('code', null, from_header.url)),
            h('p', { class: 'hint' }, 'From the extension\'s own @updateURL / @downloadURL. Moss checks it with the default interval '
                + '(Settings → Updates) and installs it only when @version goes up.'),
            h('div', { class: 'row' }, h('button', {
                class: 'btn',
                on_click: function () {
                    update_from_source(current());
                },
            }, '↻ Update now')),
            h('div', { class: 'hint' }, update_status_text(app.updates[s.id])));
    }
    if (!src) {
        const input = h('input', { type: 'text', placeholder: 'https://github.com/you/repo/blob/main/script.js' });
        return h('div', { class: 'source-box' },
            h('h3', null, 'Source'),
            h('p', { class: 'hint' }, 'Not linked to a source. Link it to a GitHub file or URL to update it from there.'),
            h('div', { class: 'row' }, input, h('button', {
                class: 'btn',
                on_click: function () {
                    link_source(input);
                },
            }, 'Link')),
            h('div', { class: 'row' },
                h('button', { class: 'btn', on_click: link_local_file }, 'Link a local file…'),
                h('span', { class: 'hint' }, 'Live-reload while you develop: the extension follows the file every time you save it.')));
    }
    if (is_local(s)) {
        const info = app.local[s.id];
        const status = info && info.error ? info.error
            : `reloads when the file is saved (while a Moss page is open)${info && info.modified ? ` · file saved ${new Date(info.modified).toLocaleString()}` : ''}`;
        return h('div', { class: 'source-box' },
            h('h3', null, 'Source'),
            h('div', { class: 'row' }, h('code', null, src.label)),
            h('div', { class: 'row' },
                h('button', {
                    class: 'btn',
                    on_click: function () {
                        update_from_source(current());
                    },
                }, info && info.error ? 'Reconnect' : '↻ Read the file now'),
                h('button', {
                    class: 'btn ghost',
                    on_click: async function () {
                        if (confirm('Unlink this extension from the file? The current code stays.')) {
                            await remove_handle(s.id);
                            delete app.local[s.id];
                            patch_source(null);
                        }
                    },
                }, 'Unlink')),
            h('div', { class: info && info.error ? 'error' : 'hint' }, status));
    }
    const u = app.updates[s.id];
    const status = update_status_text(u);
    return h('div', { class: 'source-box' },
        h('h3', null, 'Source'),
        h('div', { class: 'row' }, h('code', null, src.label || src.url)),
        h('div', { class: 'row' },
            h('label', { class: 'enabled' }, h('input', {
                type: 'checkbox', class: 'switch', checked: !!src.auto,
                on_change: function (event) {
                    patch_source({ auto: event.target.checked });
                },
            }), 'Auto-update'),
            every_select(src.every || app.settings['update.every'], function (every) {
                patch_source({ every: every });
            }),
            h('button', {
                class: 'btn',
                on_click: function () {
                    update_from_source(current());
                },
            }, '↻ Update now'),
            h('button', {
                class: 'btn ghost',
                on_click: function () {
                    if (confirm('Unlink this extension from its source? It will no longer update.')) {
                        patch_source(null);
                    }
                },
            }, 'Unlink')),
        h('div', { class: u && u.error ? 'error' : 'hint' }, u && u.error ? `${status} — ${u.error}` : status));
}

/*
 * update_from_source(s) — "↻ Update": fetch the latest version and apply it
 */
export async function update_from_source(s) {
    if (app.dirty && !confirm('You have unsaved changes in the editor. Updating replaces them. Continue?')) {
        return;
    }
    if (is_local(s)) {
        app.dirty = false;
        if (await reload_local(s, true)) {
            toast('Read the file again');
        } else {
            toast(app.local[s.id].error, 'error');
        }
        if (app.tab === 'options') {
            render_options();
        }
        return;
    }
    $('update').disabled = true;
    try {
        const check = await check_for_update(s, { settings: app.settings, manual: true });
        if (check.status === 'current') {
            await store.record_update(s.id, { status: 'current', error: null });
            toast('Already up to date');
            return;
        }
        if (check.status === 'local-changes') {
            if (!confirm('You changed this extension in Moss since it was imported. Replace your changes with the latest version from the source?')) {
                return;
            }
        }
        if (check.access.length > 0 && !confirm('The new version wants more than before:\n\n• It ' + check.access.join('\n• It ') + '\n\nUpdate anyway?')) {
            await store.record_update(s.id, { status: 'new-access', error: 'You kept the version you have.' });
            return;
        }
        const before = parse_meta(s.code).meta.version;
        app.own_write = check.code; // not an outside change: don't announce it twice
        app.scripts[s.id] = await store.put_script(apply_update(s, check));
        await store.record_update(s.id, { status: 'updated', version: check.version, updated_at: Date.now(), error: null });
        app.dirty = false;
        await select('script', s.id, true);
        toast(before === check.version ? `Updated to the latest code (still v${check.version})` : `Updated v${before} → v${check.version}`);
        // A new @grant may need a permission; Save asks for it.
        const missing = await missing_permissions(check.code);
        if (missing.length > 0) {
            toast(`The new version needs the ${missing.join(', ')} permission — click Save to grant it.`, 'error');
        }
    } catch (e) {
        await store.record_update(s.id, { status: 'error', error: e.message });
        toast(`Update failed: ${e.message}`, 'error');
    } finally {
        $('update').disabled = false;
    }
}

/*
 * set_option(key, value) — store one per-script override (empty = back to the header)
 */
export async function set_option(key, value) {
    const s = current();
    const next = Object.assign({}, s.options);
    const empty = value === '' || value === null || value === undefined || (Array.isArray(value) && value.length === 0);
    if (empty) {
        delete next[key];
    } else {
        next[key] = value;
    }
    app.scripts[s.id] = await store.patch_script(s.id, { options: next });
    toast('Option saved');
    hooks.changed();
    refresh_problems();
}

/*
 * feature_table(opts, used) -> the auto/include/exclude grid for every feature
 */
export function feature_table(opts, used) {
    const cells = [];
    const forced = opts.features || {};
    for (const name of Object.keys(FEATURES)) {
        const choice_nodes = [];
        for (const choice of ['auto', 'include', 'exclude']) {
            choice_nodes.push(h('option', { value: choice, selected: value_or(forced[name], 'auto') === choice }, choice));
        }
        cells.push(
            h('strong', null, FEATURES[name].label),
            h('select', {
                on_change: function (event) {
                    const next = Object.assign({}, (current().options || {}).features);
                    if (event.target.value === 'auto') {
                        delete next[name];
                    } else {
                        next[name] = event.target.value;
                    }
                    set_option('features', Object.keys(next).length > 0 ? next : null);
                },
            }, choice_nodes),
            h('span', { class: 'hint' }, used[name] ? `included — ${used[name]}` : 'not included'));
    }
    return h('div', { class: 'feature-table' }, cells);
}

/*
 * render_options() — fill the Advanced tab
 */
export async function render_options() {
    const s = current();
    if (s === null) {
        return;
    }
    const p = await plan(Object.assign({}, s, { code: $('code').value }), { sources: sources(), settings: app.settings, device_enabled: chrome.runtime.getManifest().permissions.includes('debugger') });
    const used = {};
    for (const f of p.features) {
        used[f.name] = f.reason;
    }
    const opts = s.options || {};
    const rows = [];
    for (const def of SCRIPT_OPTIONS) {
        let input;
        if (def.type === 'features') {
            input = feature_table(opts, used);
        } else {
            input = schema_input(def, opts[def.key], function (value) {
                set_option(def.key, value);
            });
        }
        input.id = 'option-' + def.key;
        rows.push(h('label', { for: input.id }, def.label), h('div', null, input, def.help ? h('div', { class: 'hint' }, def.help) : null));
    }
    $('options').replaceChildren(...rows);
    $('options-source').replaceChildren(source_box(current()));
}
