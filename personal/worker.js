'use strict';

import { read_any_recipe } from './recipe.js';

/*
 * save(sender, kind, name, recipe) -> request access for the calling document and register its rule.
 * recipe: the file it came from, kept as it was, or null
 */
async function save(sender, kind, name = 'Hidden section', recipe = null) {
    const site = new URL(sender.url);
    if (sender.frameId !== 0 || site.protocol !== 'https:' || site.port ||
        !(kind === 'article' ? recipe !== null : ['stories', 'lessons'].includes(kind))) {
        throw new Error('Unsupported page.');
    }
    const pattern = site.origin + '/*';
    const granted = await chrome.permissions.contains({ origins: [pattern] });
    if (!granted) {
        throw new Error('Access declined. This change lasts until reload.');
    }
    const key = 'rules:' + site.origin;
    const data = await chrome.storage.local.get(key);
    const rules = data[key] || [];
    const id = 'site-' + site.hostname;
    const registered = await chrome.scripting.getRegisteredContentScripts({ ids: [id] });
    if (!registered.length) {
        await chrome.scripting.registerContentScripts([{ id, matches: [pattern], js: ['target.js', 'rules.js'] }]);
    }
    for (const rule of rules) {
        if (rule.kind === kind) {
            rule.enabled = true;
            if (kind === 'article') {
                Object.assign(rule, { name, size: recipe.size, shared_size: recipe.size });
            }
            await chrome.storage.local.set({ [key]: rules });
            return;
        }
    }
    const more = kind === 'article' ? { size: recipe.size, shared_size: recipe.size } : {};
    rules.push({ id: crypto.randomUUID(), kind, enabled: true, name, ...more });
    await chrome.storage.local.set({ [key]: rules });
}

/*
 * keep_shared_size(origin, size) — remember the size that the file had, to go back to it
 */
async function keep_shared_size(origin, size) {
    const key = 'rules:' + origin;
    const rules = (await chrome.storage.local.get(key))[key] || [];
    for (const rule of rules) {
        if (rule.kind === 'article') {
            rule.shared_size = size;
        }
    }
    await chrome.storage.local.set({ [key]: rules });
}

chrome.runtime.onMessage.addListener(function (message, sender, respond) {
    if (message.type === 'cancel' && sender.tab) {
        const key = 'pending:' + sender.tab.id;
        chrome.storage.session.get(key).then(function (data) {
            if (data[key] && data[key].documentId === sender.documentId) {
                return chrome.storage.session.remove(key);
            }
        }).then(function () { respond({ ok: true }); });
        return true;
    }
    if (message.type === 'pending' && sender.tab && sender.frameId === 0) {
        const key = 'pending:' + sender.tab.id;
        chrome.storage.session.set({ [key]: { origin: new URL(sender.url).origin, kind: message.kind, documentId: sender.documentId } }).then(function () {
            respond({ ok: true });
        });
        return true;
    }
    if (message.type === 'import' && sender.url === chrome.runtime.getURL('popup.html')) {
        let recipe;
        try {
            recipe = read_any_recipe(message.recipe);
        } catch (error) {
            respond({ ok: false, message: error.message });
            return;
        }
        const original = message.original === undefined ? recipe : read_any_recipe(message.original);
        const request = chrome.permissions.request({ origins: [recipe.origin + '/*'] });
        request.then(async function (allowed) {
            if (!allowed) {
                throw new Error('Site access declined.');
            }
            const tab = await chrome.tabs.get(message.tabId);
            if (!tab.active || new URL(tab.url).origin !== recipe.origin) {
                throw new Error('The page changed.');
            }
            await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['target.js', 'rules.js'] });
            const [match] = await chrome.scripting.executeScript({
                target: { tabId: tab.id },
                func: function (kind) { return Boolean(globalThis.moss_target(kind)); },
                args: [recipe.kind],
            });
            if (!match.result) {
                throw new Error('The part that this recipe changes is not surely on this page. Nothing was saved.');
            }
            await save({ url: tab.url, frameId: 0 }, recipe.kind, recipe.name, recipe);
            if (recipe.kind === 'article') {
                await keep_shared_size(recipe.origin, original.size);
            }
            respond({ ok: true });
        }).catch(function (error) {
            respond({ ok: false, message: error.message });
        });
        return true;
    }
    if (message.type === 'save' && sender.url === chrome.runtime.getURL('popup.html')) {
        const request = chrome.permissions.request({ origins: [message.origin + '/*'] });
        const key = 'pending:' + message.tabId;
        chrome.storage.session.get(key).then(async function (data) {
            if (!await request) {
                throw new Error('Access declined. This change lasts until reload.');
            }
            const pending = data[key];
            const tab = await chrome.tabs.get(message.tabId);
            if (!pending || pending.origin !== message.origin || new URL(tab.url).origin !== pending.origin) {
                throw new Error('The page changed.');
            }
            const [result] = await chrome.scripting.executeScript({
                target: { tabId: tab.id, documentIds: [pending.documentId] },
                func: function (kind) {
                    return Boolean(globalThis.moss_target(kind));
                },
                args: [pending.kind],
            });
            if (!result.result) {
                throw new Error('This section changed. Choose again.');
            }
            await save({ url: tab.url, frameId: 0 }, pending.kind);
            await chrome.storage.session.remove(key);
        }).then(function () {
            respond({ ok: true });
        }, function (error) {
            respond({ ok: false, message: error.message });
        });
        return true;
    }
});

/*
 * restore() -> re-register saved sites after browser startup or extension reload
 */
async function restore() {
    const data = await chrome.storage.local.get(null);
    for (const key of Object.keys(data)) {
        if (!key.startsWith('rules:https://')) {
            continue;
        }
        const site = new URL(key.slice(6));
        const pattern = site.origin + '/*';
        const id = 'site-' + site.hostname;
        if (await chrome.permissions.contains({ origins: [pattern] })) {
            const registered = await chrome.scripting.getRegisteredContentScripts({ ids: [id] });
            if (!registered.length) {
                await chrome.scripting.registerContentScripts([{ id, matches: [pattern], js: ['target.js', 'rules.js'] }]);
            }
        }
    }
}

chrome.tabs.onRemoved.addListener(function (id) {
    chrome.storage.session.remove('pending:' + id);
});

chrome.tabs.onUpdated.addListener(function (id, change) {
    if (change.status === 'loading') {
        chrome.storage.session.remove('pending:' + id);
    }
});

chrome.runtime.onStartup.addListener(restore);
chrome.runtime.onInstalled.addListener(restore);

chrome.permissions.onRemoved.addListener(async function (removed) {
    for (const pattern of removed.origins || []) {
        if (!pattern.startsWith('https://')) {
            continue;
        }
        const site = new URL(pattern);
        const id = 'site-' + site.hostname;
        const key = 'rules:' + site.origin;
        const rules = (await chrome.storage.local.get(key))[key] || [];
        for (const rule of rules) {
            rule.enabled = false;
        }
        if (rules.length) {
            await chrome.storage.local.set({ [key]: rules });
        }
        const registered = await chrome.scripting.getRegisteredContentScripts({ ids: [id] });
        if (registered.length) {
            await chrome.scripting.unregisterContentScripts({ ids: [id] });
        }
    }
});
