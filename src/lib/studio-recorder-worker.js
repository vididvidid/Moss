'use strict';

/*
 * recorder_worker() -> persist a bounded continuation across full-page navigation
 */
export function recorder_worker() {
    const locks = new Map();

    /*
     * update(key, message, sender) -> arm, claim or cancel one continuation
     */
    async function update(key, message, sender) {
        const area = chrome.storage.session;
        if (message.verb === 'cancel') {
            await area.remove(key);
            return null;
        }
        const here = new URL(sender.url);
        if (message.verb === 'arm') {
            const job = message.job;
            const target = new URL(job && job.target);
            if (target.origin !== here.origin || target.href === here.href ||
                !Array.isArray(job.steps) || job.steps.length > 50 ||
                !Number.isInteger(job.index) || job.index < 0 || job.index > job.steps.length ||
                !Number.isFinite(job.width) || !Number.isFinite(job.height)) {
                throw new Error('Set a different destination on the current site.');
            }
            await area.set({ [key]: { ...job, target: target.href, expires: Date.now() + 5000 } });
            return null;
        }
        const job = (await area.get(key))[key];
        if (!job) {
            return null;
        }
        if (job.expires < Date.now()) {
            await area.remove(key);
            return null;
        }
        if (message.verb === 'take' && here.href === job.target) {
            await area.remove(key);
            return job;
        }
        return null;
    }

    chrome.runtime.onMessage.addListener(function (message, sender, respond) {
        if (!message || message.kind !== 'studio-recorder-job' || sender.id !== chrome.runtime.id ||
            !sender.tab || sender.frameId !== 0 || typeof sender.url !== 'string' ||
            !/^https?:\/\//.test(sender.url) || !['arm', 'take', 'cancel'].includes(message.verb)) {
            return false;
        }
        const key = 'studio-recording-job:' + sender.tab.id;
        const previous = locks.get(key) || Promise.resolve();
        const next = previous.catch(function () {}).then(function () { return update(key, message, sender); });
        locks.set(key, next);
        next.then(function (job) { respond({ job }); }, function (error) { respond({ error: error.message }); }).finally(function () {
            if (locks.get(key) === next) {
                locks.delete(key);
            }
        });
        return true;
    });
    chrome.tabs.onRemoved.addListener(function (id) {
        chrome.storage.session.remove('studio-recording-job:' + id).catch(console.error);
    });
}
