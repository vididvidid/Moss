/*
 * Host feature: split — GM_split: open a page beside the script's tab, hand it some
 * data, and close it again. Uses Chrome's split view (Chrome 155+); on older Chrome,
 * or when the tab is already split, the script's window is narrowed and the page opens
 * in a second window next to it, and the window gets its old size back on close.
 *
 * split_data in chrome.storage.session: { [tab id of the opened page]: struct split }
 *
 * struct split {
 *     script_id: string;         the script that opened it
 *     opener: number;            tab id of that script's tab
 *     how: 'split' | 'window';
 *     data: any;                 handed to the page (GM_split.data())
 *     window_id: number | null;  'window': the second window
 *     restore: { window_id, state, left, top, width, height } | null;   'window': the opener's window before
 * }
 */
moss_host_features.split = function (host) {
    'use strict';
    const KEY = 'split_data';
    let queue = Promise.resolve();

    /*
     * own_tab(conn) -> the script's tab id, or throws for background scripts
     */
    function own_tab(conn) {
        if (conn.tab_id === null || conn.tab_id === undefined) {
            throw new Error('Moss: GM_split only works in a script that runs in a tab');
        }
        return conn.tab_id;
    }

    /*
     * edit(change) -> Promise of change(data)'s result; writes are serialised
     */
    function edit(change) {
        const next = queue.then(async function () {
            const got = await chrome.storage.session.get(KEY);
            const data = got[KEY] || {};
            const result = change(data);
            const patch = {};
            patch[KEY] = data;
            await chrome.storage.session.set(patch);
            return result;
        });
        queue = next.catch(function () {});
        return next;
    }

    /*
     * can_split(opener) -> true if Chrome can put a new tab in split view with opener
     */
    function can_split(opener) {
        const none = chrome.tabs.SPLIT_VIEW_ID_NONE === undefined ? -1 : chrome.tabs.SPLIT_VIEW_ID_NONE;
        const free = opener.splitViewId === undefined || opener.splitViewId === none;
        return typeof chrome.tabs.createSplit === 'function' && free && !opener.pinned;
    }

    /*
     * open_window(opener, url, opts) -> { tab, window_id, restore }: the opener's window
     *   takes one side of its old area, a new window with url the other
     */
    async function open_window(opener, url, opts) {
        const win = await chrome.windows.get(opener.windowId);
        const restore = { window_id: win.id, state: win.state, left: win.left, top: win.top, width: win.width, height: win.height };
        const size = Math.min(0.8, Math.max(0.2, Number(opts.size) || 0.5));
        const theirs = Math.round(win.width * size);
        const ours = win.width - theirs;
        const left_side = opts.side === 'left';
        if (win.state !== 'normal') {
            await chrome.windows.update(win.id, { state: 'normal' });
        }
        await chrome.windows.update(win.id, { left: left_side ? win.left + theirs : win.left, top: win.top, width: ours, height: win.height });
        const created = await chrome.windows.create({
            url: url, type: 'normal', focused: true, top: win.top, height: win.height, width: theirs,
            left: left_side ? win.left : win.left + ours,
        });
        return { tab: created.tabs[0], window_id: created.id, restore: restore };
    }

    /*
     * restore_window(restore) -> Promise; the opener's window as it was before
     */
    async function restore_window(restore) {
        try {
            if (restore.state === 'normal') {
                await chrome.windows.update(restore.window_id, { left: restore.left, top: restore.top, width: restore.width, height: restore.height });
            } else {
                await chrome.windows.update(restore.window_id, { state: restore.state });
            }
        } catch (e) {
            // the window is gone
        }
    }

    /*
     * finish(tab_id) -> Promise<struct split | null>; forgets the page and gives the
     *   opener its window and focus back. Only the first call for a page does anything.
     */
    async function finish(tab_id) {
        const entry = await edit(function (data) {
            const found = data[String(tab_id)] || null;
            delete data[String(tab_id)];
            return found;
        });
        if (entry === null) {
            return null;
        }
        if (entry.restore !== null) {
            await restore_window(entry.restore);
        }
        try {
            const tab = await chrome.tabs.update(entry.opener, { active: true });
            await chrome.windows.update(tab.windowId, { focused: true });
        } catch (e) {
            // the opener is gone
        }
        return entry;
    }

    if (chrome.tabs && chrome.tabs.onRemoved) {
        chrome.tabs.onRemoved.addListener(function (tab_id) {
            finish(tab_id).catch(function () {});
        });
    }

    host.handlers['split.open'] = async function (conn, script, args) {
        const opener_id = own_tab(conn);
        const url = String(args[0]);
        if (!/^https?:\/\//i.test(url)) {
            throw new Error('Moss: GM_split.open needs an http(s) URL');
        }
        const opts = args[1] || {};
        const opener = await chrome.tabs.get(opener_id);
        let how = opts.how === 'window' || opts.how === 'split' ? opts.how : (can_split(opener) ? 'split' : 'window');
        let opened = null;
        if (how === 'split') {
            const create = { url: url, active: true, splitWithTabId: opener_id };
            if (opts.side === 'left') {
                create.index = opener.index;
            }
            try {
                opened = { tab: await chrome.tabs.create(create), window_id: null, restore: null };
            } catch (e) {
                if (opts.how === 'split') {
                    throw new Error(`Moss: Chrome could not split this tab (${e.message || e})`);
                }
                how = 'window';
            }
        }
        if (how === 'window') {
            opened = await open_window(opener, url, opts);
        }
        const entry = {
            script_id: script.id, opener: opener_id, how: how, data: opts.data === undefined ? null : opts.data,
            window_id: opened.window_id, restore: opened.restore,
        };
        await edit(function (data) {
            data[String(opened.tab.id)] = entry;
        });
        return { id: opened.tab.id, how: how };
    };

    host.handlers['split.close'] = async function (conn, script, args) {
        const id = args[0] === null || args[0] === undefined ? own_tab(conn) : Number(args[0]);
        const got = await chrome.storage.session.get(KEY);
        const entry = (got[KEY] || {})[String(id)];
        if (entry === undefined || entry.script_id !== script.id || (conn.tab_id !== entry.opener && conn.tab_id !== id)) {
            throw new Error('Moss: a script can only close pages it opened with GM_split');
        }
        try {
            if (entry.window_id !== null) {
                await chrome.windows.remove(entry.window_id);
            } else {
                await chrome.tabs.remove(id);
            }
        } catch (e) {
            // already closed
        }
        await finish(id);
        return true;
    };

    host.handlers['split.data'] = async function (conn, script) {
        const got = await chrome.storage.session.get(KEY);
        const entry = (got[KEY] || {})[String(own_tab(conn))];
        if (entry === undefined || entry.script_id !== script.id) {
            return null;
        }
        return { data: entry.data, opener: entry.opener, how: entry.how };
    };

    host.handlers['split.is_open'] = async function (conn, script, args) {
        const got = await chrome.storage.session.get(KEY);
        return (got[KEY] || {})[String(args[0])] !== undefined;
    };
};
