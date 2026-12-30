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
 * update_state(change) -> serialize read-modify-write operations in the worker
 */
function update_state(change) {
    const task = pending.then(async function () {
        const state = await chrome.storage.local.get({ entries: [], limit: 50 });
        const next = change(state);
        next.entries = next.entries.slice(0, next.limit);
        await chrome.storage.local.set(next);
        return next.entries;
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
    return update_state(function (state) {
        state.entries = [entry].concat(state.entries);
        return state;
    });
}

chrome.contextMenus.onClicked.addListener(function (info) {
    if (info.menuItemId === SAVE_SELECTION) {
        return save_selection(info.selectionText);
    }
});

chrome.runtime.onMessage.addListener(function (request, sender, respond) {
    if (sender.id !== chrome.runtime.id || !request) {
        return false;
    }
    const remove = request.action === 'delete' && typeof request.id === 'string';
    const set_limit = request.action === 'limit' && Number.isInteger(request.limit) && request.limit >= 1 && request.limit <= 500;
    if (!remove && !set_limit) {
        return false;
    }
    update_state(function (state) {
        if (set_limit) {
            state.limit = request.limit;
        } else {
            const remaining = [];
            for (const entry of state.entries) {
                if (entry.id !== request.id) {
                    remaining.push(entry);
                }
            }
            state.entries = remaining;
        }
        return state;
    }).then(function () {
        respond({ ok: true });
    }, function () {
        respond({ ok: false });
    });
    return true;
});

chrome.commands.onCommand.addListener(async function (command, tab) {
    if (command !== SAVE_SELECTION || !tab || !Number.isInteger(tab.id)) {
        return;
    }
    try {
        const results = await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: function () {
                return window.getSelection().toString();
            },
        });
        if (results.length > 0) {
            await save_selection(results[0].result);
        }
    } catch (error) {
        console.warn('Could not read the current selection:', error.message);
    }
});
