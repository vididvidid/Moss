'use strict';

/* Fixed browser emulation commands for explicitly granted, isolated scripts. */
/*
 * attach_device(host) -> install browser automation handlers
 */
export function attach_device(host) {
    'use strict';
    const sessions = new Map();
    const queues = new Map();
    const api = chrome.debugger;
    if (!api) {
        return;
    }

    /*
     * tab_for(conn, script) -> the explicitly authorized top-level tab
     */
    function tab_for(conn, script) {
        if (!script.grants.includes('GM_device') || conn.frame_id !== 0 || !Number.isInteger(conn.tab_id)) {
            throw new Error('GM_device requires an explicit grant and a top-level tab.');
        }
        return conn.tab_id;
    }

    /*
     * enqueue(tab_id, operation) -> run one operation per tab at a time
     */
    function enqueue(tab_id, operation) {
        const previous = queues.get(tab_id) || Promise.resolve();
        const pending = previous.catch(function () {}).then(operation);
        queues.set(tab_id, pending);
        return pending.finally(function () {
            if (queues.get(tab_id) === pending) {
                queues.delete(tab_id);
            }
        });
    }

    /*
     * detach(tab_id, session) -> release this extension's debugger and browsing overrides
     */
    async function detach(tab_id, session) {
        if (sessions.get(tab_id) !== session) {
            return false;
        }
        sessions.delete(tab_id);
        await api.detach({ tabId: tab_id }).catch(function () {});
        return true;
    }

    api.onDetach.addListener(function (target) {
        sessions.delete(target.tabId);
    });

    host.release_devices = async function (allowed_ids) {
        const pending = [];
        for (const [id, session] of sessions) {
            if (!allowed_ids.has(session.script_id)) {
                pending.push(enqueue(id, function () { return detach(id, session); }));
            }
        }
        await Promise.all(pending);
    };

    host.handlers['device.get'] = function (conn, script) {
        const session = sessions.get(tab_for(conn, script));
        return session && session.script_id === script.id ? session.view : null;
    };

    host.handlers['device.set'] = function (conn, script, args) {
        const tab_id = tab_for(conn, script);
        const mode = args[0];
        const orientation = (args[1] && args[1].orientation) || 'portrait';
        if (!['mobile', 'tablet'].includes(mode) || !['portrait', 'landscape'].includes(orientation)) {
            throw new Error('Use mobile or tablet with portrait or landscape orientation.');
        }
        return enqueue(tab_id, async function () {
            if (!await host.opts.get_script(conn)) {
                throw new Error('Moss: this script is no longer enabled.');
            }
            const target = { tabId: tab_id };
            let session = sessions.get(tab_id);
            if (session && session.script_id !== script.id) {
                throw new Error('Another script already controls this tab’s device.');
            }
            if (!session) {
                await api.attach(target, '1.3');
                session = { script_id: script.id, view: null };
                sessions.set(tab_id, session);
            }
            const portrait = mode === 'mobile' ? [390, 844] : [820, 1180];
            const landscape = orientation === 'landscape';
            const width = portrait[landscape ? 1 : 0];
            const height = portrait[landscape ? 0 : 1];
            const view = { mode, width, height };
            try {
                await api.sendCommand(target, 'Emulation.setDeviceMetricsOverride', {
                    width, height, screenWidth: width, screenHeight: height, deviceScaleFactor: 1, mobile: true,
                    screenOrientation: { type: landscape ? 'landscapePrimary' : 'portraitPrimary', angle: landscape ? 90 : 0 },
                });
                await api.sendCommand(target, 'Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
                if (!await host.opts.get_script(conn)) {
                    throw new Error('Moss: this script is no longer enabled.');
                }
                session.view = view;
                await chrome.tabs.reload(tab_id);
                return view;
            } catch (error) {
                await detach(tab_id, session);
                throw error;
            }
        });
    };

    host.handlers['device.clear'] = function (conn, script) {
        const tab_id = tab_for(conn, script);
        return enqueue(tab_id, async function () {
            const session = sessions.get(tab_id);
            if (!session) {
                return null;
            }
            if (session.script_id !== script.id) {
                throw new Error('Another script already controls this tab’s device.');
            }
            await detach(tab_id, session);
            await chrome.tabs.reload(tab_id);
            return null;
        });
    };
}
