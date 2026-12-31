'use strict';
/*
 * New versions of Moss itself. Chrome downloads them for copies from the Chrome Web Store;
 * this decides when to switch over: by itself while nobody is using Moss, otherwise after
 * a press on "Restart Moss" or the next time Chrome starts. Runs in the service worker.
 *
 * Stored as moss_update: { ready: version | '', from: version | '', at: time, reopen: boolean }
 */
import { newest_version } from './news.js';
import { compare_versions } from './updater.js';

export const UPDATE_KEY = 'moss_update';

/*
 * load_update() -> what is kept about updates, always with every field
 */
export async function load_update() {
    const got = await chrome.storage.local.get(UPDATE_KEY);
    const kept = Object.assign({ ready: '', from: '', at: 0, reopen: false }, got[UPDATE_KEY]);
    if (kept.ready && compare_versions(kept.ready, chrome.runtime.getManifest().version) <= 0) {
        kept.ready = ''; // already running
    }
    return kept;
}

/*
 * change_update(patch) — keep a few of those fields
 */
async function change_update(patch) {
    await chrome.storage.local.set({ [UPDATE_KEY]: Object.assign(await load_update(), patch) });
}

/*
 * open_pages() -> addresses of the Moss pages that are open now, the popup and side panel included
 */
async function open_pages() {
    const out = [];
    for (const context of await chrome.runtime.getContexts({ contextTypes: ['TAB', 'POPUP', 'SIDE_PANEL'] })) {
        out.push(context.documentUrl || '');
    }
    return out;
}

/*
 * restart_when_quiet(busy) -> true when it restarted into the waiting version.
 * busy: extensions on open websites are talking to Moss, and would be cut off
 */
export async function restart_when_quiet(busy) {
    const kept = await load_update();
    if (!kept.ready || busy || (await open_pages()).length > 0) {
        return false;
    }
    chrome.runtime.reload();
    return true;
}

/*
 * restart_now() -> 'studio' when work could be lost there, else restarts and opens Moss again
 */
export async function restart_now() {
    for (const url of await open_pages()) {
        if (url.includes('/src/studio/')) {
            return 'studio';
        }
    }
    await change_update({ reopen: true });
    chrome.runtime.reload();
    return 'restarting';
}

/*
 * update_waiting(version) — Chrome has downloaded a new Moss
 */
export async function update_waiting(version) {
    await change_update({ ready: version, at: Date.now() });
}

/*
 * update_done(previous) -> true when Moss should open again, because the person asked for the restart
 */
export async function update_done(previous) {
    const kept = await load_update();
    await change_update({ ready: '', from: previous, at: Date.now(), reopen: false });
    return kept.reopen;
}

/*
 * check_moss_update(items) -> { status: 'current' | 'coming' | 'folder' | 'later', version }
 *   folder: this copy was added by hand and a newer one exists; items: the latest news
 */
export async function check_moss_update(items) {
    const here = chrome.runtime.getManifest().version;
    const self = await chrome.management.getSelf();
    if (self.installType === 'development') {
        const newest = newest_version(items);
        const newer = newest !== '' && compare_versions(newest, here) > 0;
        return { status: newer ? 'folder' : 'current', version: newer ? newest : here };
    }
    const reply = await chrome.runtime.requestUpdateCheck();
    const names = { update_available: 'coming', throttled: 'later', no_update: 'current' };
    return { status: names[reply.status] || 'later', version: reply.version || here };
}
