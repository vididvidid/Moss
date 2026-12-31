'use strict';
/*
 * Where Studio keeps its drafts, so that Home can list them without opening Studio.
 */
export const STORAGE = 'moss-studio-draft';
export const PROJECT_STORAGE = 'moss-studio-projects';
export const PROJECT_ACTIVE = 'moss-studio-active';
export const MAX_PROJECTS = 40;

/*
 * project_key(id) -> dedicated local key for a saved project
 */
export function project_key(id) {
    return id === 'original' ? STORAGE : STORAGE + ':' + id;
}

/*
 * project_ids() -> saved project ids; "original" is always one of them
 */
export function project_ids() {
    try {
        const list = JSON.parse(localStorage.getItem(PROJECT_STORAGE) || '["original"]');
        if (Array.isArray(list) && list.includes('original')) {
            return list.slice(0, MAX_PROJECTS);
        }
    } catch (error) {
        // An unreadable list falls back to the first project.
    }
    return ['original'];
}

/*
 * load_projects() -> [{ id, name, places }] for every draft that has been saved
 */
export function load_projects() {
    const out = [];
    for (const id of project_ids()) {
        const raw = localStorage.getItem(project_key(id));
        if (!raw) {
            continue;
        }
        let spec = {};
        try {
            spec = JSON.parse(raw) || {};
        } catch (error) {
            // Studio explains a damaged draft when it is opened.
        }
        out.push({ id, name: String(spec.name || 'Untitled extension'), places: Array.isArray(spec.places) ? spec.places : [] });
    }
    return out;
}

/*
 * add_project() -> the id of a new empty slot; throws when every slot is taken
 */
export function add_project() {
    const ids = project_ids();
    if (ids.length >= MAX_PROJECTS) {
        throw new Error('You have ' + MAX_PROJECTS + ' drafts. Delete one in Home to make room.');
    }
    const id = crypto.randomUUID();
    localStorage.setItem(PROJECT_STORAGE, JSON.stringify([...ids, id]));
    return id;
}

/*
 * remove_project(id) — forget a draft and its earlier versions
 */
export function remove_project(id) {
    for (const suffix of ['', ':history', ':access']) {
        localStorage.removeItem(project_key(id) + suffix);
    }
    const left = [];
    for (const other of project_ids()) {
        if (other !== id || other === 'original') {
            left.push(other);
        }
    }
    localStorage.setItem(PROJECT_STORAGE, JSON.stringify(left));
    if (localStorage.getItem(PROJECT_ACTIVE) === id) {
        localStorage.removeItem(PROJECT_ACTIVE);
    }
}
