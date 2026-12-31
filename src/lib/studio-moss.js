'use strict';

import { compile_studio, parse_scope_patterns, RECORDER_STORE, validate_studio } from './studio.js';
import { load_scripts, new_id, patch_script, put_script, remove_script } from './store.js';

export const STUDIO_APPS_KEY = 'studio_apps';

/*
 * studio_app_data_key(app_id) -> storage key for a live Studio app's persistent data
 */
export function studio_app_data_key(app_id) {
    return 'studio_app_data:' + app_id;
}

/*
 * load_studio_apps() -> { [app_id]: struct studio_app }
 */
export async function load_studio_apps() {
    const got = await chrome.storage.local.get(STUDIO_APPS_KEY);
    return got[STUDIO_APPS_KEY] || {};
}

/*
 * save_studio_apps(apps) -> persist the studio_apps registry
 */
async function save_studio_apps(apps) {
    await chrome.storage.local.set({ [STUDIO_APPS_KEY]: apps });
}

/*
 * moss_job(verb, extra) -> hand a playback to the next page of the same recording. Copied into
 * the generated script, so it may not use anything outside itself.
 */
async function moss_job(verb, extra) {
    const job = GM_getValue('studio_job');
    if (verb === 'arm') {
        GM_setValue('studio_job', { ...extra.job, until: Date.now() + 10000 });
        return null;
    }
    if (!job || (verb === 'take' && job.target !== location.href)) {
        return null;
    }
    GM_deleteValue('studio_job');
    return verb === 'take' && job.until > Date.now() ? job : null;
}

// Where the recorder keeps its steps while Moss runs it.
const MOSS_STORE = '{ read: async function (key) { return GM_getValue(key); }, ' +
    'write: async function (key, value) { GM_setValue(key, value); }, ' +
    'remove: async function (key) { GM_deleteValue(key); }, job: ' + moss_job.toString() + ' }';

/*
 * runs_on_page(spec) -> true when Moss itself can put this extension's panel on websites
 */
export function runs_on_page(spec) {
    const automation = spec.automation || {};
    return spec.places.includes('page') && spec.capabilities.length === 0 && !automation.device && !automation.companion;
}

/*
 * export_only_places(spec) -> placements Chrome gives only to an extension of its own
 */
export function export_only_places(spec) {
    const out = [];
    for (const place of spec.places) {
        if (['newtab', 'alarm', 'shortcut', 'toolbar', 'external'].includes(place) || (place === 'page' && !runs_on_page(spec))) {
            out.push(place);
        }
    }
    return out;
}

/*
 * studio_live_script(app_id, raw_spec) -> a .moss script that runs this Studio extension inside Moss
 */
export function studio_live_script(app_id, raw_spec) {
    const spec = validate_studio(raw_spec);
    const name = spec.name.replace(/[\r\n\u2028\u2029]/g, ' ').trim();
    const header = [
        '// ==Moss==',
        '// name: ' + name,
        '// version: ' + (spec.release || '1.0.0'),
        '// description: Built in Moss Studio',
        '// folder: Studio extensions',
    ];
    if (!runs_on_page(spec)) {
        // Its views open from Moss, so there is nothing to add to websites.
        header.push('// sandbox: extension', '// ==/Moss==', '');
        return header.join('\n') + '\n/* Studio live extension: ' + app_id + ' */\n';
    }
    header.push('// sandbox: isolated');
    for (const pattern of parse_scope_patterns(spec.scope)) {
        header.push('// match: ' + pattern);
    }
    header.push('// noframes:', '// ==/Moss==', '');
    for (const file of compile_studio({ ...spec, places: ['page'] }).files) {
        if (file.path === 'page.js') {
            return header.join('\n') + '\n' + file.content.replace(RECORDER_STORE, function () { return MOSS_STORE; });
        }
    }
    throw new Error('The page placement did not produce a script.');
}

/*
 * find_app_for_studio(apps, studio_id) -> existing app entry for studio_id, or null
 */
function find_app_for_studio(apps, studio_id) {
    for (const app_id of Object.keys(apps)) {
        if (apps[app_id] && apps[app_id].studio_id === studio_id) {
            return apps[app_id];
        }
    }
    return null;
}

/*
 * install_studio_in_moss(studio_id, raw_spec) -> { app_id, script_id, spec }
 */
export async function install_studio_in_moss(studio_id, raw_spec) {
    const spec = validate_studio(raw_spec);
    const apps = await load_studio_apps();
    const existing = find_app_for_studio(apps, studio_id);
    const app_id = existing ? existing.id : 'app_' + crypto.randomUUID().replace(/-/g, '').slice(0, 12);
    const scripts = await load_scripts();
    const script_id = existing && existing.script_id && scripts[existing.script_id] ? existing.script_id : new_id();
    const code = studio_live_script(app_id, spec);
    const now = Date.now();
    await put_script({
        id: script_id,
        code: code,
        enabled: true,
        options: {},
        source: { kind: 'studio', studio_id: studio_id, app_id: app_id, label: 'Moss Studio' },
        created_at: existing ? existing.installed_at : now,
    });
    apps[app_id] = {
        id: app_id,
        studio_id: studio_id,
        script_id: script_id,
        spec: spec,
        enabled: true,
        installed_at: existing ? existing.installed_at : now,
        updated_at: now,
    };
    await save_studio_apps(apps);
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        try {
            await chrome.runtime.sendMessage({ type: 'sync.wait' });
        } catch (error) {
            // Ignore when background sync is unavailable.
        }
    }
    return { app_id: app_id, script_id: script_id, spec: spec };
}

/*
 * toggle_studio_app(app_id, enabled) -> update enabled state for a live Studio app
 */
export async function toggle_studio_app(app_id, enabled) {
    const apps = await load_studio_apps();
    const app = apps[app_id];
    if (!app) {
        return null;
    }
    app.enabled = Boolean(enabled);
    app.updated_at = Date.now();
    await save_studio_apps(apps);
    if (app.script_id) {
        await patch_script(app.script_id, { enabled: app.enabled });
    }
    return app;
}

/*
 * remove_studio_from_moss(app_id) -> remove a live Studio app and its companion script
 */
export async function remove_studio_from_moss(app_id) {
    const apps = await load_studio_apps();
    const app = apps[app_id];
    if (!app) {
        return false;
    }
    delete apps[app_id];
    await save_studio_apps(apps);
    if (app.script_id) {
        await remove_script(app.script_id);
    }
    await chrome.storage.local.remove(studio_app_data_key(app_id));
    return true;
}
