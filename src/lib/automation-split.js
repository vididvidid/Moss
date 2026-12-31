'use strict';

/* GM_split — scope companion handles to the opener, child tab and script. */
/*
 * attach_split(host) -> install browser automation handlers
 */
export function attach_split(host) {
    'use strict';
    const prefix = 'moss_companion_';
    const lifetime = 30 * 60 * 1000;
    const maximum_payload = 32 * 1024;

    /*
     * own_tab(conn, script) -> trusted top-level tab ID with the explicit grant
     */
    function own_tab(conn, script) {
        if (!script.grants.includes('GM_split') || !Number.isInteger(conn.tab_id) || conn.frame_id !== 0) {
            throw new Error('GM_split requires an explicit grant and a top-level tab.');
        }
        return conn.tab_id;
    }

    /*
     * record(id) -> live companion context, if present
     */
    async function record(id) {
        if (!Number.isInteger(id)) {
            return null;
        }
        const key = prefix + id;
        const entry = (await chrome.storage.session.get(key))[key];
        if (!entry) {
            return null;
        }
        return entry;
    }

    /*
     * cleanup(id) -> clear the closed tab's payload and orphaned children
     */
    async function cleanup(id) {
        const stored = await chrome.storage.session.get(null);
        for (const [key, entry] of Object.entries(stored)) {
            if (!key.startsWith(prefix)) {
                continue;
            }
            if (entry.child === id || entry.parent === id) {
                await chrome.storage.session.remove(key);
                if (entry.parent === id && entry.child !== id) {
                    await chrome.tabs.remove(entry.child).catch(function () {});
                }
            }
        }
    }

    chrome.tabs.onRemoved.addListener(function (id) {
        cleanup(id).catch(function (error) { console.warn('Moss companion cleanup', error); });
    });

    /*
     * create_companion(parent, how, side) -> dummy child tab and actual placement
     */
    async function create_companion(parent, how, side) {
        if (how !== 'window' && typeof chrome.tabs.createSplit === 'function') {
            let child;
            try {
                child = await chrome.tabs.create({
                    windowId: parent.windowId, url: 'about:blank', pinned: parent.pinned,
                    index: parent.index + (side === 'right' ? 1 : 0), active: false,
                    splitWithTabId: parent.id,
                });
                if (!Number.isInteger(child.splitViewId) || child.splitViewId < 0) {
                    throw new Error('The tab could not enter native split view.');
                }
                return { id: child.id, how: 'split' };
            } catch (error) {
                if (child) {
                    await chrome.tabs.remove(child.id).catch(function () {});
                }
                if (how === 'split') {
                    throw error;
                }
            }
        }
        if (how === 'split') {
            throw new Error('Native split view requires a browser with Chrome 155 split APIs. Choose Window.');
        }
        const opener = await chrome.windows.get(parent.windowId);
        const width = Math.max(320, Math.round((opener.width || 900) / 2));
        const companion = await chrome.windows.create({
            url: 'about:blank', type: 'normal', focused: false, width,
            height: opener.height || 640, top: opener.top,
            left: (opener.left || 0) + (side === 'right' ? (opener.width || 900) - width : 0),
        });
        if (!companion || !companion.tabs || !companion.tabs[0]) {
            if (companion && companion.id !== undefined) {
                await chrome.windows.remove(companion.id).catch(function () {});
            }
            throw new Error('Could not open a companion window.');
        }
        return { id: companion.tabs[0].id, how: 'window' };
    }

    host.handlers['split.open'] = async function (conn, script, args) {
        const parent = own_tab(conn, script);
        const url = new URL(String(args[0]));
        if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
            throw new Error('GM_split requires an HTTP or HTTPS destination without credentials.');
        }
        const options = args[1] || {};
        const how = options.how || 'auto';
        const side = options.side || 'right';
        if (!['auto', 'window', 'split'].includes(how) || !['left', 'right'].includes(side)) {
            throw new Error('Choose left or right and auto, window or split.');
        }
        const json = JSON.stringify(options.data === undefined ? null : options.data);
        if (new TextEncoder().encode(json).length > maximum_payload) {
            throw new Error('Companion data exceeds 32 KiB.');
        }
        const opener = await chrome.tabs.get(parent);
        const opened = await create_companion(opener, how, side);
        const key = prefix + opened.id;
        try {
            await chrome.storage.session.set({
                [key]: {
                    parent, child: opened.id, script_id: script.id, origin: url.origin,
                    data: JSON.parse(json), expires: Date.now() + lifetime,
                },
            });
            await chrome.tabs.get(parent);
            try {
                await chrome.tabs.update(opened.id, { url: url.href });
            } catch (error) {
                const still_open = await chrome.tabs.get(opened.id).then(function () { return true; }, function () { return false; });
                if (still_open) {
                    throw error;
                }
                // Preserve the handle when the user closes the window during delivery.
                // The caller can observe isOpen=false and finish its own job cleanup.
                await chrome.storage.session.remove(key);
            }
            return opened;
        } catch (error) {
            await chrome.storage.session.remove(key).catch(function () {});
            await chrome.tabs.remove(opened.id).catch(function () {});
            throw error;
        }
    };

    host.handlers['split.data'] = async function (conn, script) {
        const entry = await record(own_tab(conn, script));
        if (!entry || entry.expires <= Date.now() || entry.script_id !== script.id || new URL(conn.url).origin !== entry.origin) {
            return null;
        }
        return { id: entry.child, data: entry.data };
    };

    host.handlers['split.is_open'] = async function (conn, script, args) {
        const opener = own_tab(conn, script);
        const entry = await record(args[0]);
        if (!entry || entry.parent !== opener || entry.script_id !== script.id) {
            return false;
        }
        return chrome.tabs.get(entry.child).then(function () { return true; }, function () { return false; });
    };

    host.handlers['split.close'] = async function (conn, script, args) {
        const opener = own_tab(conn, script);
        const entry = await record(args[0]);
        if (!entry || entry.parent !== opener || entry.script_id !== script.id) {
            return false;
        }
        await chrome.storage.session.remove(prefix + entry.child);
        return chrome.tabs.remove(entry.child).then(function () { return true; }, function () { return false; });
    };
}
