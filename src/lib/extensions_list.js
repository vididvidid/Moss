'use strict';
/*
 * Every extension as one kind of item, however it was made. Home and the toolbar popup both
 * draw from this list.
 *
 * struct item {
 *     key, name, note, folder: string;
 *     icon: string;              address of its picture
 *     script: object | null;     the installed code; null for a draft
 *     draft: string | null;      its Studio project
 *     app: object | null;        its running copy, when it was made from parts
 *     meta: struct meta | null;
 *     search, href: string;      text to search in; where it is edited, from the src folder
 *     look_key: string;          where its icon and folder choices are kept
 * }
 */
import { app_icon, icon_url } from './app_icon.js';
import { category_of } from './categories.js';
import { parse_meta } from './meta.js';
import { request_permissions_for } from './permissions.js';
import { site_summary } from './site_rules.js';
import { patch_script } from './store.js';
import { PLACES } from './studio.js';
import { toggle_studio_app } from './studio-moss.js';
import { load_projects } from './studio-projects.js';

/*
 * load_looks() -> { key: { seed, folder } }: icons people shuffled and folders they chose
 */
export async function load_looks() {
    return (await chrome.storage.local.get('looks')).looks || {};
}

/*
 * change_look(key, change) — remember a new icon seed or folder for one extension
 */
export async function change_look(key, change) {
    const looks = await load_looks();
    looks[key] = { ...looks[key], ...change };
    await chrome.storage.local.set({ looks });
}

/*
 * seed_for(key, looks) -> what its icon is drawn from
 */
export function seed_for(key, looks) {
    return (looks[key] && looks[key].seed) || key;
}

/*
 * places_text(places) -> "Toolbar popup, Side panel"
 */
function places_text(places) {
    const names = [];
    for (const place of places) {
        if (PLACES[place]) {
            names.push(PLACES[place]);
        }
    }
    return names.slice(0, 2).join(', ') + (names.length > 2 ? ` and ${names.length - 2} more` : '');
}

/*
 * script_item(script, apps, looks) -> struct item for installed code
 */
function script_item(script, apps, looks) {
    const meta = parse_meta(script.code).meta;
    const studio = script.source && script.source.kind === 'studio' ? script.source : null;
    const live = studio && apps[studio.app_id] ? apps[studio.app_id] : null;
    const key = studio ? studio.studio_id : script.id;
    const look = looks[key] || {};
    const about = [meta.name, meta.description].concat(meta.tag, meta.match.length < 8 ? meta.match : []).join(' ');
    const header_folder = studio ? '' : meta.folder.replace(/^\/+|\/+$/g, '');
    return {
        key: script.id, name: meta.name || 'Untitled extension', script, draft: studio ? key : null, app: live, meta, look_key: key,
        note: live ? places_text(live.spec.places) : site_summary(Object.assign({}, meta, { sandbox: (script.options || {}).sandbox || meta.sandbox })),
        folder: look.folder || header_folder || category_of(about),
        icon: /^(https:|data:image\/)/.test(meta.icon) && !look.seed ? meta.icon : icon_url(app_icon(seed_for(key, looks))),
        search: [meta.name, meta.description, meta.namespace, meta.author, meta.folder].concat(meta.tag, meta.match, meta.include).join(' ').toLowerCase(),
        href: studio ? 'studio/index.html?project=' + encodeURIComponent(key) : 'studio/script.html?id=' + encodeURIComponent(script.id),
    };
}

/*
 * list_extensions(scripts, apps, looks) -> struct item[], by name
 */
export function list_extensions(scripts, apps, looks) {
    const out = [];
    const shown = new Set();
    for (const script of Object.values(scripts)) {
        const item = script_item(script, apps, looks);
        shown.add(item.draft);
        out.push(item);
    }
    for (const project of load_projects()) {
        if (!shown.has(project.id)) {
            out.push({
                key: 'draft-' + project.id, name: project.name, script: null, draft: project.id, app: null, meta: null, look_key: project.id,
                note: 'Draft · ' + (places_text(project.places) || 'not finished'), folder: (looks[project.id] || {}).folder || 'Drafts',
                icon: icon_url(app_icon(seed_for(project.id, looks))), search: project.name.toLowerCase(),
                href: 'studio/index.html?project=' + encodeURIComponent(project.id),
            });
        }
    }
    out.sort(function (a, b) { return a.name.localeCompare(b.name); });
    return out;
}

/*
 * by_folder(items) -> Map of folder name to items: the ones that are on first, drafts last
 */
export function by_folder(items) {
    const names = new Set();
    for (const item of items) {
        names.add(item.folder);
    }
    const sorted = [...names].sort(function (a, b) { return Number(a === 'Drafts') - Number(b === 'Drafts') || a.localeCompare(b); });
    const folders = new Map();
    for (const name of sorted) {
        folders.set(name, []);
    }
    for (const on of [true, false]) {
        for (const item of items) {
            if (on === !!(item.script && item.script.enabled)) {
                folders.get(item.folder).push(item);
            }
        }
    }
    return folders;
}

/*
 * switch_item(item, on) — switch one extension on or off. Call it straight from a click:
 * Chrome shows its permission question only then.
 */
export async function switch_item(item, on) {
    if (on) {
        await request_permissions_for(item.script.code);
    }
    if (item.app) {
        await toggle_studio_app(item.app.id, on);
    } else {
        await patch_script(item.script.id, { enabled: on });
    }
}

/*
 * problem_of(item, status) -> what went wrong with it, or ''
 */
export function problem_of(item, status) {
    if (item.script === null) {
        return '';
    }
    const failed = ((status.sync_status || {}).errors || {})[item.script.id];
    const thrown = ((status.script_errors || {})[item.script.id] || [])[0];
    return String(failed || (thrown ? thrown.message : '')).split('\n')[0];
}
