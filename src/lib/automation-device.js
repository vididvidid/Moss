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
    const IDLE_MS = 10 * 60e3;   // control without a phone view is given back after this long without input
    const KEYS = { Enter: 13, Escape: 27, Tab: 9, Backspace: 8, Delete: 46, ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39 };
    if (!api) {
        for (const name of ['control', 'input', 'get', 'set', 'clear']) {
            host.handlers['device.' + name] = function () {
                throw new Error('Phone view and real clicks are not part of this copy of Moss. Nothing was done.');
            };
        }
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
        clearTimeout(session.timer);
        await api.detach({ tabId: tab_id }).catch(function () {});
        return true;
    }

    api.onDetach.addListener(function (target) {
        const session = sessions.get(target.tabId);
        if (session) {
            clearTimeout(session.timer);
        }
        sessions.delete(target.tabId);
    });

    /*
     * keep(tab_id, session) — give the tab back when a script forgets to
     */
    function keep(tab_id, session) {
        clearTimeout(session.timer);
        session.timer = setTimeout(function () {
            if (session.view === null) {
                void enqueue(tab_id, function () { return detach(tab_id, session); });
            }
        }, IDLE_MS);
    }

    /*
     * send(tab_id, method, params) -> one browser command to that tab
     */
    function send(tab_id, method, params) {
        return api.sendCommand({ tabId: tab_id }, method, params);
    }

    /*
     * hold(event) -> Promise; as long as a button or finger stays down
     */
    function hold(event) {
        return new Promise(function (resolve) { setTimeout(resolve, Math.min(Math.max(Number(event.hold_ms) || 0, 0), 10e3)); });
    }

    /*
     * send_event(tab_id, event) -> Promise; one click, tap, key or text, as a person makes it
     */
    async function send_event(tab_id, event) {
        const at = { x: Number(event.x), y: Number(event.y) };
        if (['click', 'tap'].includes(event.type) && !(at.x >= 0 && at.y >= 0 && at.x < 1e5 && at.y < 1e5)) {
            throw new Error('A click needs x and y inside the page.');
        }
        if (event.type === 'click') {
            const button = event.button === 'right' ? 'right' : 'left';
            const buttons = button === 'right' ? 2 : 1;
            await send(tab_id, 'Input.dispatchMouseEvent', { type: 'mouseMoved', ...at });
            for (let count = 1; count <= (event.count === 2 ? 2 : 1); count++) {
                await send(tab_id, 'Input.dispatchMouseEvent', { type: 'mousePressed', ...at, button, buttons, clickCount: count });
                await hold(event);
                await send(tab_id, 'Input.dispatchMouseEvent', { type: 'mouseReleased', ...at, button, buttons: 0, clickCount: count });
            }
        } else if (event.type === 'tap') {
            await send(tab_id, 'Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
            await hold(event);
            await send(tab_id, 'Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        } else if (event.type === 'text' && typeof event.text === 'string' && event.text.length <= 10000) {
            await send(tab_id, 'Input.insertText', { text: event.text });
        } else if (event.type === 'key' && typeof event.key === 'string' && (KEYS[event.key] || [...event.key].length === 1)) {
            const named = KEYS[event.key];
            const letter = /^[a-z0-9]$/i.test(event.key);
            const code = named ? event.key : letter ? (/\d/.test(event.key) ? 'Digit' : 'Key') + event.key.toUpperCase() : event.key === ' ' ? 'Space' : '';
            const key = { key: event.key, code, windowsVirtualKeyCode: named || (letter || event.key === ' ' ? event.key.toUpperCase().charCodeAt(0) : 0) };
            const text = event.key === 'Enter' ? '\r' : named ? undefined : event.key;
            await send(tab_id, 'Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', ...key, text });
            await send(tab_id, 'Input.dispatchKeyEvent', { type: 'keyUp', ...key });
        } else {
            throw new Error('GM_device.input knows click, tap, text and key.');
        }
    }

    /*
     * Take or give back real control of the tab. The page is not reloaded and keeps its view.
     */
    host.handlers['device.control'] = function (conn, script, args) {
        const tab_id = tab_for(conn, script);
        return enqueue(tab_id, async function () {
            let session = sessions.get(tab_id);
            if (session && session.script_id !== script.id) {
                throw new Error('Another script already controls this tab’s device.');
            }
            if (!args[0]) {
                if (session && session.view === null) {
                    await detach(tab_id, session);
                }
                return false;
            }
            if (!await host.opts.get_script(conn)) {
                throw new Error('Moss: this script is no longer enabled.');
            }
            if (!session) {
                await api.attach({ tabId: tab_id }, '1.3');
                session = { script_id: script.id, view: null };
                sessions.set(tab_id, session);
            }
            // The page behaves as if it had the focus, also while the side panel has it.
            await send(tab_id, 'Emulation.setFocusEmulationEnabled', { enabled: true });
            keep(tab_id, session);
            return true;
        });
    };

    host.handlers['device.input'] = function (conn, script, args) {
        const tab_id = tab_for(conn, script);
        const events = args[0];
        if (!Array.isArray(events) || events.length > 100) {
            throw new Error('GM_device.input needs a list of at most 100 events.');
        }
        return enqueue(tab_id, async function () {
            const session = sessions.get(tab_id);
            if (!session || session.script_id !== script.id) {
                throw new Error('This script does not control the tab. Chrome’s debugging bar may have been cancelled.');
            }
            for (const event of events) {
                await send_event(tab_id, event || {});
            }
            keep(tab_id, session);
            return true;
        });
    };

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
