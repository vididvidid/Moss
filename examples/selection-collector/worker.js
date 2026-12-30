'use strict';

const SAVE_SELECTION = 'save-selection';

chrome.runtime.onInstalled.addListener(function () {
    chrome.contextMenus.removeAll(function () {
        chrome.contextMenus.create({
            id: SAVE_SELECTION,
            title: 'Save selection',
            contexts: ['selection'],
        });
    });
});

let pending = Promise.resolve();

/*
 * update_entries(change) -> serialize read-modify-write operations in the worker
 */
function update_entries(change) {
    const task = pending.then(async function () {
        const state = await chrome.storage.local.get({ entries: [], limit: 50 });
        const entries = change(state.entries).slice(0, state.limit);
        await chrome.storage.local.set({ entries: entries });
        return entries;
    });
    pending = task.catch(function (error) {
        console.error('Could not update selections:', error);
    });
    return task;
}

/*
 * save_selection(text) -> add nonempty selected text
 */
function save_selection(text) {
    const selected = typeof text === 'string' ? text.trim() : '';
    if (!selected) {
        return Promise.resolve(null);
    }
    const entry = { id: crypto.randomUUID(), text: selected };
    return update_entries(function (entries) {
        return [entry].concat(entries);
    });
}

chrome.contextMenus.onClicked.addListener(function (info) {
    if (info.menuItemId === SAVE_SELECTION) {
        return save_selection(info.selectionText);
    }
});

chrome.runtime.onMessage.addListener(function (request, sender, respond) {
    if (sender.id !== chrome.runtime.id || !request || request.action !== 'delete' || typeof request.id !== 'string') {
        return false;
    }
    update_entries(function (entries) {
        const remaining = [];
        for (const entry of entries) {
            if (entry.id !== request.id) {
                remaining.push(entry);
            }
        }
        return remaining;
    }).then(function () {
        respond({ ok: true });
    }, function () {
        respond({ ok: false });
    });
    return true;
});
