'use strict';

const TICK = 'timestamp';

/*
 * ensure_alarm() -> restore the schedule if needed
 */
async function ensure_alarm() {
    if (!await chrome.alarms.get(TICK)) {
        await chrome.alarms.create(TICK, { periodInMinutes: 1 });
    }
}

chrome.runtime.onInstalled.addListener(ensure_alarm);
chrome.runtime.onStartup.addListener(ensure_alarm);
chrome.alarms.onAlarm.addListener(async function (alarm) {
    if (alarm.name === TICK) {
        await chrome.storage.local.set({ last_tick: Date.now() });
    }
});
