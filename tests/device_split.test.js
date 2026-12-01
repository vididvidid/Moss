'use strict';
/*
 * Tests for GM_device (device emulation over chrome.debugger) and GM_split (a page
 * beside the script's tab: Chrome split view, or two windows side by side).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { plan } from '../src/lib/bundler.js';
import { resolve_settings } from '../src/lib/settings.js';
import { fs_sources, read, run_in_vm } from './helpers.js';

const SETTINGS = resolve_settings({});

/*
 * event() -> a fake chrome event that keeps its listeners in .fns
 */
function event() {
    const fns = [];
    return {
        fns: fns,
        addListener: function (fn) { fns.push(fn); },
        removeListener: function () {},
    };
}

/*
 * session_store() -> a fake chrome.storage.session
 */
function session_store() {
    const data = {};
    return {
        data: data,
        get: async function (key) {
            const out = {};
            if (key in data) {
                out[key] = structuredClone(data[key]);
            }
            return out;
        },
        set: async function (patch) {
            Object.assign(data, structuredClone(patch));
        },
    };
}

/*
 * host_with(feature, chrome, grants) -> a Moss host with one feature, for script "sTest"
 */
function host_with(feature, chrome, grants) {
    const code = `${read('src/shared/host/core.js')}\n${read(`src/shared/host/${feature}.js`)}`;
    return run_in_vm(code, { chrome: chrome, navigator: { userAgent: 'Mozilla/5.0 Chrome/131.0.1.2 Safari/537.36' } }).moss_host({
        get_script: async function () {
            return { id: 'sTest', name: 'T', grants: grants, connect: [] };
        },
    });
}

/*
 * plain(value) -> value copied out of the VM realm, for deepEqual
 */
function plain(value) {
    return JSON.parse(JSON.stringify(value));
}

/*
 * sent(calls, method, test) -> params of the last DevTools command `method` that passes test
 */
function sent(calls, method, test) {
    let found = null;
    for (const call of calls) {
        if (call[0] === method && (test === undefined || test(call[1]))) {
            found = call[1];
        }
    }
    return found;
}

test('GM_device / GM_split: detected, and device emulation needs the debugger permission', async function () {
    const code = '// ==UserScript==\n// @name D\n// @match *://*/*\n// @grant GM_device\n// ==/UserScript==\n'
        + 'GM_device.set("mobile"); GM_split.open("https://a.test/");\n';
    const p = await plan({ id: 'sTest', code: code, enabled: true, options: {}, source: null }, { sources: fs_sources(), settings: SETTINGS });
    assert.ok(p.host_features.includes('device'));
    assert.ok(p.host_features.includes('split'));
    assert.equal(p.permissions.length, 1);
    assert.equal(p.permissions[0].name, 'debugger');
});

test('GM_device: emulates a phone, reports it, and goes back to desktop', async function () {
    const calls = [];
    let attached = false;
    const chrome = {
        storage: { session: session_store() },
        tabs: { onRemoved: event(), reload: async function (id) { calls.push(['reload', id]); } },
        debugger: {
            onDetach: event(),
            attach: async function (target) { attached = true; calls.push(['attach', target.tabId]); },
            detach: async function (target) { attached = false; calls.push(['detach', target.tabId]); },
            getTargets: async function () { return [{ tabId: 9, attached: attached }]; },
            sendCommand: async function (target, method, params) { calls.push([method, params]); return {}; },
        },
    };
    const conn = { script_id: 'sTest', tab_id: 9 };
    await assert.rejects(host_with('device', chrome, []).handle(conn, 'device.set', ['mobile', {}]), /@grant GM_device/);
    const host = host_with('device', chrome, ['GM_device']);

    const em = await host.handle(conn, 'device.set', ['mobile', { view_w: 1200, view_h: 800 }]);
    assert.equal(em.mode, 'mobile');
    assert.equal(em.width, 412);
    assert.equal(em.fit, 0.87, 'zoomed so 915 px fit in 800');
    assert.equal(sent(calls, 'Emulation.setDeviceMetricsOverride').mobile, true);
    assert.match(sent(calls, 'Emulation.setUserAgentOverride').userAgent, /Android .* Chrome\/131\.0\.0\.0 Mobile Safari/);
    assert.deepEqual(plain(calls[calls.length - 1]), ['reload', 9]);
    assert.equal((await host.handle(conn, 'device.get', [])).mode, 'mobile');

    const tablet = await host.handle(conn, 'device.set', ['tablet', { orientation: 'landscape', view_w: 412, view_h: 915, reload: false }]);
    assert.equal(tablet.width, 1280, 'landscape');
    assert.equal(tablet.real_w, 1200, 'keeps the real size from before emulating');
    assert.doesNotMatch(sent(calls, 'Emulation.setUserAgentOverride').userAgent, /Mobile/, 'a tablet\'s user agent has no "Mobile"');

    calls.length = 0;
    assert.equal(await host.handle(conn, 'device.set', ['desktop', {}]), true);
    assert.deepEqual(plain(calls), [['detach', 9], ['reload', 9]]);
    assert.equal(await host.handle(conn, 'device.get', []), null);
    await assert.rejects(host.handle(conn, 'device.set', ['watch', {}]), /unknown device/);
});

test('GM_split: Chrome split view when it can, else two windows that are put back on close', async function () {
    const calls = [];
    const tabs = {
        SPLIT_VIEW_ID_NONE: -1,
        onRemoved: event(),
        get: async function (id) { return { id: id, index: 2, windowId: 1, splitViewId: -1, pinned: false }; },
        create: async function (props) { calls.push(['tabs.create', props]); return { id: 20 }; },
        remove: async function (id) {
            calls.push(['tabs.remove', id]);
            for (const fn of tabs.onRemoved.fns) {
                fn(id);
            }
        },
        update: async function (id, props) { calls.push(['tabs.update', id, props]); return { id: id, windowId: 1 }; },
        createSplit: async function () { return 1; },
    };
    const windows = {
        get: async function () { return { id: 1, state: 'maximized', left: 0, top: 0, width: 1600, height: 900 }; },
        update: async function (id, props) { calls.push(['windows.update', id, props]); return {}; },
        create: async function (props) { calls.push(['windows.create', props]); return { id: 2, tabs: [{ id: 30 }] }; },
        remove: async function (id) { calls.push(['windows.remove', id]); },
    };
    const chrome = { storage: { session: session_store() }, tabs: tabs, windows: windows };
    const host = host_with('split', chrome, []);
    const conn = { script_id: 'sTest', tab_id: 5 };

    const split = await host.handle(conn, 'split.open', ['https://b.test/', { data: { job: 1 } }]);
    assert.deepEqual(plain(split), { id: 20, how: 'split' });
    assert.deepEqual(plain(calls[0]), ['tabs.create', { url: 'https://b.test/', active: true, splitWithTabId: 5 }]);
    assert.deepEqual(plain(await host.handle({ script_id: 'sTest', tab_id: 20 }, 'split.data', [])), { data: { job: 1 }, opener: 5, how: 'split' });
    assert.equal(await host.handle({ script_id: 'sTest', tab_id: 21 }, 'split.data', []), null, 'other tabs get nothing');
    await assert.rejects(host.handle({ script_id: 'sTest', tab_id: 21 }, 'split.close', [20]), /only close pages it opened/);
    assert.equal(await host.handle(conn, 'split.is_open', [20]), true);
    await host.handle(conn, 'split.close', [20]);
    assert.equal(await host.handle(conn, 'split.is_open', [20]), false);

    // Older Chrome: no split view API, so the window is halved and a second one opens.
    delete tabs.createSplit;
    calls.length = 0;
    const win = await host.handle(conn, 'split.open', ['https://c.test/', { size: 0.4 }]);
    assert.deepEqual(plain(win), { id: 30, how: 'window' });
    assert.deepEqual(plain(calls), [
        ['windows.update', 1, { state: 'normal' }],
        ['windows.update', 1, { left: 0, top: 0, width: 960, height: 900 }],
        ['windows.create', { url: 'https://c.test/', type: 'normal', focused: true, top: 0, height: 900, width: 640, left: 960 }],
    ]);
    calls.length = 0;
    await host.handle({ script_id: 'sTest', tab_id: 30 }, 'split.close', []);
    assert.deepEqual(plain(calls.slice(0, 2)), [['windows.remove', 2], ['windows.update', 1, { state: 'maximized' }]]);
    await assert.rejects(host.handle(conn, 'split.open', ['javascript:alert(1)', {}]), /http\(s\) URL/);
});

/*
 * fake_port(name, sender) -> a runtime port whose messages are kept in .sent; .emit(msg)
 *   delivers a message to the listener side
 */
function fake_port(name, sender) {
    const on_message = event();
    const on_disconnect = event();
    return {
        name: name, sender: sender, sent: [], onMessage: on_message, onDisconnect: on_disconnect,
        postMessage: function (msg) { this.sent.push(structuredClone(msg)); },
        emit: function (msg) {
            for (const fn of on_message.fns) {
                fn(msg);
            }
        },
    };
}

test('GM_sidePanel: the side panel shows the active tab\'s panel and sends clicks back', async function () {
    const on_connect = event();
    const chrome = {
        runtime: { onConnect: on_connect, getURL: function (p) { return `chrome-extension://moss/${p}`; } },
        tabs: { create: async function () {} },
        sidePanel: { open: async function () { throw new Error('no user gesture'); } },
    };
    const host = host_with('panel', chrome, []);
    const pushed = [];
    const conn = host.attach({ script_id: 'sTest', tab_id: 4, send: function (msg) { pushed.push(structuredClone(msg)); } });
    assert.equal(await host.handle(conn, 'panel.register', ['followMe']), false, 'no side panel yet');

    // A page can't pretend to be the side panel.
    const fake = fake_port('moss-sidepanel', { tab: { id: 4 }, url: 'https://evil.test/' });
    on_connect.fns[0](fake);
    fake.emit({ watch: 4 });
    assert.deepEqual(fake.sent, []);

    const side = fake_port('moss-sidepanel', { url: 'chrome-extension://moss/src/sidepanel/sidepanel.html' });
    on_connect.fns[0](side);
    side.emit({ watch: 4 });
    assert.deepEqual(plain(side.sent[0]), { panels: [{ key: conn.key, title: 'followMe' }], showing: conn.key });
    assert.deepEqual(plain(pushed), [{ push: 'panel', shown: true }]);

    await host.handle(conn, 'panel.render', ['<div data-moss-id="m0">hi</div>']);
    assert.deepEqual(plain(side.sent[side.sent.length - 1]), { render: { key: conn.key, html: '<div data-moss-id="m0">hi</div>' } });
    side.emit({ event: { id: 'm0', type: 'click' } });
    assert.deepEqual(plain(pushed[pushed.length - 1]), { push: 'panel_event', event: { id: 'm0', type: 'click' } });

    // Another tab has no panel: the side panel says so and the script hears it is hidden.
    side.emit({ watch: 8 });
    assert.deepEqual(plain(side.sent[side.sent.length - 1]), { panels: [], showing: null });
    assert.deepEqual(plain(pushed[pushed.length - 1]), { push: 'panel', shown: false });
    await assert.rejects(host.handle(conn, 'panel.open', []), /click the Moss toolbar button/);

    // The page goes away: back on its tab, nothing is shown.
    side.emit({ watch: 4 });
    host.detach(conn);
    assert.deepEqual(plain(side.sent[side.sent.length - 1]), { panels: [], showing: null });
});
