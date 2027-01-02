'use strict';
/*
 * chrome.storage.local layout (schema_version 2):
 *   scripts  { [id]: struct script }
 *   modules  { [name]: { name, code, updated_at } }   — names like "utils/text"
 *   settings { [key]: value }                         — see settings.js
 *   moss_enabled: boolean                             — global on/off; missing = on
 *   trash    { [id]: { script, values, deleted_at } } — deleted scripts, restorable
 *   tokens   { [id]: secret }                         — authenticates script ports
 *   updates  { [id]: { checked_at, status, error, version, updated_at } } — see updater.js
 *   values:<id>                                       — a script's GM values
 *   versions:<id> [{ code, saved }]                   — earlier code of a script, newest first
 *   worked:<id>   { code, saved }                     — the last code that ran without errors
 *   schema_version: 2                                 — see migrate.js
 *
 * struct script {
 *     id: string;
 *     code: string;
 *     enabled: boolean;
 *     options: { [key]: value };   per-script overrides, see SCRIPT_OPTIONS
 *     source: struct source | null; where it was imported from, see updater.js
 *     created_at, updated_at: number;
 * }
 */
const MOST_VERSIONS = 20;

/*
 * area() -> chrome.storage.local
 */
function area() {
    return chrome.storage.local;
}

/*
 * read(key, fallback) -> the stored value of key, or fallback when missing
 */
async function read(key, fallback) {
    const got = await area().get(key);
    if (got[key] === undefined || got[key] === null) {
        return fallback;
    }
    return got[key];
}

/*
 * load_scripts() -> { [id]: struct script }
 */
export function load_scripts() {
    return read('scripts', {});
}

/*
 * load_modules() -> { [name]: { name, code, updated_at } }
 */
export function load_modules() {
    return read('modules', {});
}

/*
 * load_settings_raw() -> only the settings the user changed (see resolve_settings)
 */
export function load_settings_raw() {
    return read('settings', {});
}

/*
 * load_moss_enabled() -> false only when Moss was switched off from the dashboard
 */
export async function load_moss_enabled() {
    return (await read('moss_enabled', true)) !== false;
}

/*
 * save_moss_enabled(on) — switch every script on or off at once, keeping each one's own toggle
 */
export async function save_moss_enabled(on) {
    await area().set({ moss_enabled: on });
}

/*
 * load_updates() -> { [id]: last update check }
 */
export function load_updates() {
    return read('updates', {});
}

/*
 * new_id() -> a fresh script id such as "s3f9c0a1b2c4d"
 */
export function new_id() {
    return 's' + crypto.randomUUID().replace(/-/g, '').slice(0, 12);
}

/*
 * load_versions(id) -> [{ code, saved }], the earlier code of a script, newest first
 */
export function load_versions(id) {
    return read(`versions:${id}`, []);
}

/*
 * keep_worked(id, code) — remember this code as the last one that ran without errors on a website
 */
export async function keep_worked(id, code) {
    const scripts = await load_scripts();
    if (scripts[id] !== undefined && scripts[id].code === code) {
        await area().set({ [`worked:${id}`]: { code, saved: Date.now() } });
    }
}

/*
 * load_worked(id) -> { code, saved }, the last code that ran without errors, or null
 */
export function load_worked(id) {
    return read(`worked:${id}`, null);
}

/*
 * put_script(script) -> the stored struct script (created or replaced); code that it replaces is
 * kept as an earlier version
 */
export async function put_script(script) {
    const scripts = await load_scripts();
    const before = scripts[script.id];
    if (before !== undefined && before.code !== script.code) {
        const versions = [{ code: before.code, saved: before.updated_at || Date.now() }].concat(await load_versions(script.id));
        await area().set({ [`versions:${script.id}`]: versions.slice(0, MOST_VERSIONS) });
    }
    scripts[script.id] = Object.assign({ options: {}, source: null }, script, { updated_at: Date.now() });
    await area().set({ scripts: scripts });
    return scripts[script.id];
}

/*
 * patch_script(id, patch) -> the updated struct script, or null if id is unknown
 */
export async function patch_script(id, patch) {
    const scripts = await load_scripts();
    if (scripts[id] === undefined) {
        return null;
    }
    scripts[id] = Object.assign({}, scripts[id], patch, { updated_at: Date.now() });
    await area().set({ scripts: scripts });
    return scripts[id];
}

/*
 * remove_script(id) — delete a script and its stored values
 */
export async function remove_script(id) {
    const scripts = await load_scripts();
    delete scripts[id];
    await area().set({ scripts: scripts });
    await area().remove([`values:${id}`, `versions:${id}`, `worked:${id}`]);
}

/*
 * load_trash() -> { [id]: { script, values, deleted_at } }
 */
export function load_trash() {
    return read('trash', {});
}

/*
 * trash_script(id) — move a script and its values to the trash
 */
export async function trash_script(id) {
    const scripts = await load_scripts();
    if (scripts[id] === undefined) {
        return;
    }
    const trash = await load_trash();
    trash[id] = { script: scripts[id], values: await load_values(id), deleted_at: Date.now() };
    delete scripts[id];
    await area().set({ scripts: scripts, trash: trash });
    await area().remove(`values:${id}`);
}

/*
 * restore_script(id) -> the restored struct script, or null if it is not in the trash
 */
export async function restore_script(id) {
    const trash = await load_trash();
    const item = trash[id];
    if (item === undefined) {
        return null;
    }
    const scripts = await load_scripts();
    scripts[id] = item.script;
    delete trash[id];
    const patch = { scripts: scripts, trash: trash };
    patch[`values:${id}`] = item.values || {};
    await area().set(patch);
    return item.script;
}

/*
 * purge_trash(id) — delete one trashed script for good, or every one when id is null
 */
export async function purge_trash(id) {
    const trash = await load_trash();
    const gone = [];
    for (const key of id === null ? Object.keys(trash) : [id]) {
        delete trash[key];
        gone.push(`versions:${key}`, `worked:${key}`);
    }
    await area().set({ trash: trash });
    await area().remove(gone);
}

/*
 * put_module(name, code) — create or replace a user module
 */
export async function put_module(name, code) {
    const modules = await load_modules();
    modules[name] = { name: name, code: code, updated_at: Date.now() };
    await area().set({ modules: modules });
}

/*
 * remove_module(name) — delete a user module
 */
export async function remove_module(name) {
    const modules = await load_modules();
    delete modules[name];
    await area().set({ modules: modules });
}

/*
 * save_settings(settings) — store the settings object
 */
export async function save_settings(settings) {
    await area().set({ settings: settings });
}

/*
 * tokens_for(ids) -> { [id]: secret }, creating a secret for each id that has none
 */
export async function tokens_for(ids) {
    const tokens = await read('tokens', {});
    let changed = false;
    for (const id of ids) {
        if (tokens[id] === undefined) {
            tokens[id] = crypto.randomUUID();
            changed = true;
        }
    }
    if (changed) {
        await area().set({ tokens: tokens });
    }
    return tokens;
}

/*
 * load_values(id) -> a script's GM values
 */
export function load_values(id) {
    return read(`values:${id}`, {});
}

/*
 * save_values(id, values) — replace a script's GM values
 */
export async function save_values(id, values) {
    const patch = {};
    patch[`values:${id}`] = values;
    await area().set(patch);
}

/*
 * record_update(id, info) — remember the last update check of a script. Kept apart from
 * `scripts` so a check doesn't trigger a rebuild of every script.
 */
export async function record_update(id, info) {
    const updates = await load_updates();
    updates[id] = Object.assign({}, updates[id], info, { checked_at: Date.now() });
    await area().set({ updates: updates });
}
