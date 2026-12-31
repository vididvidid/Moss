'use strict';
/*
 * Extensions linked to a file on this computer reload when the file is saved.
 */
import { has_access, load_handle, read_file, reconnect } from '../lib/local_files.js';
import { parse_meta } from '../lib/meta.js';
import * as store from '../lib/store.js';
import { sha256 } from '../lib/updater.js';
import { app, current, hooks, toast } from './common.js';

/*
 * is_local(s) -> true if the script is linked to a file on this computer
 */
export function is_local(s) {
    return s !== null && !!s.source && s.source.kind === 'local';
}

/*
 * apply_local_text(s, text) — store the file's text as the script's code
 */
export async function apply_local_text(s, text) {
    const source = Object.assign({}, s.source, { hash: await sha256(text), updated_at: Date.now() });
    app.own_write = text;
    app.scripts[s.id] = await store.put_script(Object.assign({}, s, { code: text, source: source }));
    await hooks.replaced(s.id);
}

/*
 * reload_local(s, ask) -> true if the file was read; ask: allowed to show the browser's
 * permission prompt (only from a click)
 */
export async function reload_local(s, ask) {
    const handle = await load_handle(s.id);
    if (handle === undefined) {
        app.local[s.id] = { modified: 0, error: 'The file link was lost — link the file again.' };
        return false;
    }
    if (!(await has_access(handle)) && !(ask && (await reconnect(handle)))) {
        app.local[s.id] = { modified: 0, error: 'The browser needs your OK to read the file again — click Reconnect.' };
        return false;
    }
    const known = app.local[s.id];
    const file = await read_file(handle);
    app.local[s.id] = { modified: file.modified, error: null };
    if (known && known.modified === file.modified && file.text === s.code) {
        return true;
    }
    if (file.text === s.code) {
        return true;
    }
    if (current() !== null && current().id === s.id && app.dirty) {
        toast(`${handle.name} changed, but you have unsaved edits here — save or discard them to reload.`, 'error');
        return true;
    }
    await apply_local_text(s, file.text);
    toast(`Reloaded "${parse_meta(file.text).meta.name}" from ${handle.name}`);
    return true;
}

let watching = false;

/*
 * watch_local_files() — reload every linked script whose file changed (runs every 1.5 s)
 */
export async function watch_local_files() {
    if (watching) {
        return;
    }
    watching = true;
    try {
        for (const id of Object.keys(app.scripts)) {
            const s = app.scripts[id];
            if (is_local(s)) {
                await reload_local(s, false);
            }
        }
    } catch (e) {
        console.error('Moss: watching local files failed', e);
    } finally {
        watching = false;
    }
}
