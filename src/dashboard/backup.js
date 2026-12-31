'use strict';
/*
 * Backup, restore and the status report, all as files on this computer.
 */
import { slugify } from '../lib/bundler.js';
import { file_extension, script_format } from '../lib/formats.js';
import { parse_meta } from '../lib/meta.js';
import { migrate_state, SCHEMA_VERSION } from '../lib/migrate.js';
import * as store from '../lib/store.js';
import { zip } from '../lib/zip.js';
import { $, app, download, h, hooks, load_all, load_status, toast } from '../workspace/common.js';

/*
 * export_backup() — download scripts, modules, settings and values as JSON
 */
export async function export_backup() {
    const all = await chrome.storage.local.get(null);
    const values = {};
    for (const key of Object.keys(all)) {
        if (key.startsWith('values:')) {
            values[key] = all[key];
        }
    }
    const data = {
        moss: SCHEMA_VERSION,
        exported_at: new Date().toISOString(),
        scripts: all.scripts || {},
        modules: all.modules || {},
        settings: all.settings || {},
        updates: all.updates || {},
        values: values,
        trash: all.trash || {},
    };
    if (app.settings['backup.include_externals']) {
        data.require_cache = all.require_cache || {};
        data.resource_cache = all.resource_cache || {};
    }
    const name = `moss-backup-${new Date().toISOString().slice(0, 10)}.json`;
    download(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), name);
}

/*
 * export_scripts_zip() — every script as its own file (.moss or .user.js, by its header)
 * plus user modules under modules/, in one .zip; each file installs in Moss, and the
 * .user.js ones in Tampermonkey or Violentmonkey too
 */
export function export_scripts_zip() {
    const files = [];
    const used = {};
    for (const id of Object.keys(app.scripts)) {
        const code = app.scripts[id].code;
        const format = script_format(code);
        const meta = parse_meta(code).meta;
        const folder = meta.folder.replace(/^\/+|\/+$/g, '');
        let path = `scripts/${folder === '' ? '' : `${folder}/`}${slugify(meta.name)}`;
        if (used[path]) {
            used[path]++;
            path += `-${used[path]}`;
        } else {
            used[path] = 1;
        }
        files.push({ path: path + file_extension(format === null ? 'userscript' : format), content: code });
    }
    for (const name of Object.keys(app.modules)) {
        files.push({ path: `modules/${name}.js`, content: app.modules[name].code });
    }
    if (files.length === 0) {
        toast('There are no extensions to download yet.');
        return;
    }
    const name = `moss-scripts-${new Date().toISOString().slice(0, 10)}.zip`;
    download(new Blob([zip(files)], { type: 'application/zip' }), name);
}

/*
 * import_backup(file) — merge a backup into storage (older backups are migrated first)
 */
export async function import_backup(file) {
    try {
        let data = JSON.parse(await file.text());
        if (typeof data.moss !== 'number') {
            throw new Error('not a Moss backup');
        }
        if (data.moss < SCHEMA_VERSION) {
            data = migrate_state(Object.assign({}, data, { schema_version: data.moss })).data;
        }
        if (data.selective === true) {
            const scripts = await store.load_scripts();
            const patch = {};
            let added = 0;
            for (const [id, script] of Object.entries(data.scripts || {})) {
                if (Object.hasOwn(scripts, id)) {
                    continue;
                }
                if (!script || script.id !== id || typeof script.code !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(id)) {
                    throw new Error('Invalid script in selection.');
                }
                scripts[id] = { ...script, enabled: false };
                const key = 'values:' + id;
                if (data.values && Object.hasOwn(data.values, key)) {
                    patch[key] = data.values[key];
                }
                added++;
            }
            if (added && confirm('Add ' + added + ' extensions, switched off? Existing extensions keep their edits.')) {
                await chrome.storage.local.set({ ...patch, scripts });
                await load_all();
                hooks.changed();
            }
            toast(added ? 'Selection reviewed.' : 'All of these extensions already exist.');
            return;
        }
        const script_count = Object.keys(data.scripts || {}).length;
        const module_count = Object.keys(data.modules || {}).length;
        if (!confirm(`Restore ${script_count} extension(s) and ${module_count} shared module(s)? Items with the same id or name are replaced; everything else is kept.`)) {
            return;
        }
        const scripts = await store.load_scripts();
        const modules = await store.load_modules();
        const updates = await store.load_updates();
        const patch = {
            scripts: Object.assign(scripts, data.scripts),
            modules: Object.assign(modules, data.modules),
            updates: Object.assign(updates, data.updates),
            settings: Object.assign({}, app.settings, data.settings),
        };
        if (data.trash) {
            patch.trash = Object.assign(await store.load_trash(), data.trash);
        }
        const caches = await chrome.storage.local.get(['require_cache', 'resource_cache']);
        if (data.require_cache) {
            patch.require_cache = Object.assign(caches.require_cache || {}, data.require_cache);
        }
        if (data.resource_cache) {
            patch.resource_cache = Object.assign(caches.resource_cache || {}, data.resource_cache);
        }
        await chrome.storage.local.set(Object.assign(patch, data.values));
        await load_all();
        hooks.changed();
        toast(`Restored ${script_count} extension(s)`);
    } catch (e) {
        toast(`Restore failed: ${e.message}`, 'error');
    }
}

/*
 * download_diagnostics() — browser and Moss status with counts only: no code, names or addresses
 */
export async function download_diagnostics() {
    await load_status();
    const sync = app.status.sync_status || {};
    const issue = (await chrome.storage.session.get('launcher_issue')).launcher_issue;
    const report = {
        last_launcher_issue: ['stale_tab', 'permission_declined', 'unavailable_command'].includes(issue) ? issue : 'none',
        version: 1,
        moss: chrome.runtime.getManifest().version,
        browser: (navigator.userAgent.match(/Chrome\/[0-9.]+/) || ['Unknown'])[0],
        enabled: app.enabled,
        user_scripts: app.status.user_scripts === true,
        registered_errors: Object.keys(sync.errors || {}).length,
        runtime_errors: Object.keys(app.status.script_errors || {}).length,
        scripts: Object.keys(app.scripts).length,
        worker_available: typeof app.status.user_scripts === 'boolean',
    };
    download(new Blob([JSON.stringify(report, null, 4)], { type: 'application/json' }), 'moss-diagnostics.json');
}

/*
 * open_backup_picker() — choose which extensions go into a backup
 */
export function open_backup_picker() {
    const list = $('backup-items');
    list.replaceChildren();
    for (const script of Object.values(app.scripts)) {
        const checkbox = h('input', { type: 'checkbox', value: script.id });
        list.append(h('label', { class: 'row' }, checkbox, parse_meta(script.code).meta.name || script.id));
    }
    $('select-backup').showModal();
}

/*
 * save_selection(event) — download the ticked extensions with their saved data
 */
export async function save_selection(event) {
    event.preventDefault();
    const scripts = {};
    const values = {};
    for (const checkbox of $('backup-items').querySelectorAll('input:checked')) {
        const id = checkbox.value;
        if (app.scripts[id]) {
            scripts[id] = app.scripts[id];
            values['values:' + id] = await store.load_values(id);
        }
    }
    if (!Object.keys(scripts).length) {
        return;
    }
    const data = { moss: SCHEMA_VERSION, scripts, values, selective: true };
    download(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), 'moss-selection.json');
    $('select-backup').close();
}
