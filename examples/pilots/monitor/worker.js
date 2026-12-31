'use strict';

let pending = Promise.resolve();

/*
 * check() -> compare the local fixture with its durable previous value
 */
async function check() {
    const reply = await fetch('http://127.0.0.1:8765/status.txt', { cache: 'no-store', redirect: 'error' });
    if (!reply.ok) {
        throw new Error('Local fixture unavailable.');
    }
    const next = await reply.text();
    if (next.length > 4096) {
        throw new Error('Fixture exceeds 4,096 characters.');
    }
    const state = await chrome.storage.local.get({ changes: [], value: null });
    if (state.value !== null && state.value !== next) {
        state.changes.unshift({ at: Date.now(), value: next });
    }
    await chrome.storage.local.set({ value: next, changes: state.changes.slice(0, 20), error: '' });
}

/*
 * schedule() -> serialize manual and periodic checks
 */
function schedule() {
    pending = pending.then(check).catch(function () {
        return chrome.storage.local.set({ error: 'Local fixture unavailable. Try again.' });
    });
    return pending;
}

chrome.runtime.onInstalled.addListener(function () {
    chrome.alarms.create('monitor', { periodInMinutes: 15 });
});
chrome.alarms.onAlarm.addListener(function (alarm) {
    if (alarm.name === 'monitor') {
        schedule();
    }
});
chrome.runtime.onMessage.addListener(function (message, sender, respond) {
    if (sender.url === chrome.runtime.getURL('popup.html') && message.type === 'check') {
        schedule().then(function () { respond(true); });
        return true;
    }
});
