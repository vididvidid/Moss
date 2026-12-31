'use strict';

/*
 * recorder_worker() -> persist a bounded continuation across full-page navigation
 */
export function recorder_worker(options = {}, attach_device = null, attach_split = null) {
    const locks = new Map();
    const device_calls = new Set(['device.get', 'device.set', 'device.clear']);
    const split_calls = new Set(['companion.open', 'companion.status', 'companion.close', 'companion.take', 'companion.finish']);
    const script = { id: 'studio-recorder', grants: [] };
    const host = { handlers: {}, opts: { get_script: async function () { return script; } } };
    if (attach_device) {
        script.grants.push('GM_device');
        attach_device(host);
    }
    if (attach_split) {
        script.grants.push('GM_split');
        attach_split(host);
    }

    /*
     * browser_operation(message, sender) -> run a fixed adapter operation from the recorder
     */
    async function browser_operation(message, sender) {
        const conn = { tab_id: sender.tab.id, frame_id: sender.frameId, url: sender.url };
        const key = 'studio-companion-result:';
        if (device_calls.has(message.verb) && attach_device) {
            const run = host.handlers[message.verb];
            if (!run) {
                throw new Error('Device emulation is unavailable in this browser.');
            }
            return run(conn, script, [message.device, { orientation: message.orientation }]);
        }
        if (!split_calls.has(message.verb) || !attach_split) {
            throw new Error('This automation capability is disabled.');
        }
        if (message.verb === 'companion.open') {
            if (sender.url === options.companion) {
                throw new Error('Start the companion from the main recording.');
            }
            return host.handlers['split.open'](conn, script, [options.companion, {
                how: 'auto', side: 'right', data: { studio_run: !message.setup, note: options.note },
            }]);
        }
        if (message.verb === 'companion.take' || message.verb === 'companion.finish') {
            if (sender.url !== options.companion) {
                return null;
            }
            const envelope = await host.handlers['split.data'](conn, script);
            if (!envelope || !envelope.data.studio_run) {
                return null;
            }
            const result_key = key + conn.tab_id;
            const store = chrome.storage.session;
            const previous = (await store.get(result_key))[result_key];
            if (message.verb === 'companion.take') {
                if (previous) {
                    return null;
                }
                await store.set({ [result_key]: { state: 'running' } });
                return envelope.data;
            }
            if (previous && previous.state === 'running') {
                await store.set({ [result_key]: {
                    state: message.ok ? 'done' : 'failed',
                    text: String(message.text || '').slice(0, 1000),
                } });
            }
            return null;
        }
        const open = await host.handlers['split.is_open'](conn, script, [message.id]);
        if (!open) {
            return { state: 'closed' };
        }
        const result_key = key + message.id;
        if (message.verb === 'companion.close') {
            await chrome.storage.session.remove(result_key);
            await host.handlers['split.close'](conn, script, [message.id]);
            return null;
        }
        return (await chrome.storage.session.get(result_key))[result_key] || { state: 'waiting' };
    }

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
            !/^https?:\/\//.test(sender.url) ||
            (!['arm', 'take', 'cancel'].includes(message.verb) && !device_calls.has(message.verb) && !split_calls.has(message.verb))) {
            return false;
        }
        const key = 'studio-recording-job:' + sender.tab.id;
        const previous = locks.get(key) || Promise.resolve();
        const next = previous.catch(function () {}).then(function () {
            return device_calls.has(message.verb) || split_calls.has(message.verb) ?
                browser_operation(message, sender) : update(key, message, sender);
        });
        locks.set(key, next);
        next.then(function (job) { respond({ job }); }, function (error) { respond({ error: error.message }); }).finally(function () {
            if (locks.get(key) === next) {
                locks.delete(key);
            }
        });
        return true;
    });
    chrome.tabs.onRemoved.addListener(function (id) {
        chrome.storage.session.remove(['studio-recording-job:' + id, 'studio-companion-result:' + id]).catch(console.error);
    });
}
