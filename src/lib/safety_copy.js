'use strict';
/*
 * Safety copies: once a day Moss keeps a copy of every extension in a second place in this
 * browser (IndexedDB), so that a damaged or emptied chrome.storage does not take them along.
 * Nothing leaves the computer. Removing Moss removes the copies too.
 *
 * struct safety_copy {
 *     day: string;       "2027-01-01", one copy a day
 *     saved: number;     when it was made
 *     count: number;     how many extensions are in it
 *     data: { [key]: value };   the parts of chrome.storage.local named in PARTS, and values:<id>
 * }
 */
const DATABASE = 'moss-safety';
const TABLE = 'copies';
const PARTS = ['scripts', 'modules', 'settings', 'studio_apps', 'looks'];
const MOST_COPIES = 5;

/*
 * count_in(data) -> how many extensions are in it
 */
function count_in(data) {
    return Object.keys(data.scripts || {}).length;
}

/*
 * table(mode, work) -> what the request made by work(store) gives
 */
function table(mode, work) {
    return new Promise(function (resolve, reject) {
        const opening = indexedDB.open(DATABASE, 1);
        opening.onupgradeneeded = function () { opening.result.createObjectStore(TABLE, { keyPath: 'day' }); };
        opening.onerror = function () { reject(opening.error); };
        opening.onsuccess = function () {
            const database = opening.result;
            const change = database.transaction(TABLE, mode);
            const request = work(change.objectStore(TABLE));
            change.oncomplete = function () {
                database.close();
                resolve(request.result);
            };
            change.onabort = function () {
                database.close();
                reject(change.error);
            };
        };
    });
}

/*
 * parts_of(all) -> the parts of the whole storage that belong in a copy
 */
export function parts_of(all) {
    const data = {};
    for (const key of Object.keys(all)) {
        if (PARTS.includes(key) || key.startsWith('values:')) {
            data[key] = all[key];
        }
    }
    return data;
}

/*
 * old_days(copies) -> the days to throw away: all but the newest, and never the fullest copy
 */
export function old_days(copies) {
    const sorted = copies.slice();
    sorted.sort(function (a, b) { return b.saved - a.saved; });
    let fullest = null;
    for (const copy of sorted) {
        if (fullest === null || copy.count > fullest.count) {
            fullest = copy;
        }
    }
    const out = [];
    for (let i = MOST_COPIES; i < sorted.length; i++) {
        if (sorted[i] !== fullest) {
            out.push(sorted[i].day);
        }
    }
    return out;
}

/*
 * missing_from(data, now) -> { patch, count }: what to store so that everything in the copy that
 * is gone comes back. What exists now is never replaced.
 */
export function missing_from(data, now) {
    const patch = {};
    let count = 0;
    for (const part of ['scripts', 'modules', 'studio_apps', 'looks']) {
        const merged = { ...(now[part] || {}) };
        let added = 0;
        for (const [id, item] of Object.entries(data[part] || {})) {
            if (!Object.hasOwn(merged, id)) {
                merged[id] = item;
                added++;
            }
        }
        if (added > 0) {
            patch[part] = merged;
        }
        if (part === 'scripts') {
            count = added;
        }
    }
    if (now.settings === undefined && data.settings !== undefined) {
        patch.settings = data.settings;
    }
    for (const key of Object.keys(data)) {
        if (key.startsWith('values:') && now[key] === undefined) {
            patch[key] = data[key];
        }
    }
    return { patch, count };
}

/*
 * list_copies() -> [struct safety_copy], the newest first
 */
export async function list_copies() {
    const copies = await table('readonly', function (store) { return store.getAll(); });
    copies.sort(function (a, b) { return b.saved - a.saved; });
    return copies;
}

/*
 * keep_copy(now) — make today's copy, unless there is one or there is nothing to keep
 */
export async function keep_copy(now) {
    const day = new Date(now).toISOString().slice(0, 10);
    if (await table('readonly', function (store) { return store.getKey(day); }) !== undefined) {
        return;
    }
    const data = parts_of(await chrome.storage.local.get(null));
    if (count_in(data) === 0) {
        return; // never let an emptied storage push out the good copies
    }
    await table('readwrite', function (store) { return store.put({ day, saved: now, count: count_in(data), data }); });
    for (const old of old_days(await list_copies())) {
        await table('readwrite', function (store) { return store.delete(old); });
    }
}

/*
 * bring_back(copy) -> how many missing extensions came back
 */
export async function bring_back(copy) {
    const { patch, count } = missing_from(copy.data, await chrome.storage.local.get(null));
    await chrome.storage.local.set(patch);
    return count;
}

/*
 * lost_copy() -> the newest copy when every extension is gone without having been deleted, or null
 */
export async function lost_copy() {
    const now = await chrome.storage.local.get(['scripts', 'trash', 'studio_apps']);
    if (count_in(now) > 0 || Object.keys(now.trash || {}).length > 0 || Object.keys(now.studio_apps || {}).length > 0) {
        return null;
    }
    const copies = await list_copies();
    return copies.length > 0 ? copies[0] : null;
}
