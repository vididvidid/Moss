'use strict';

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attach_device } from '../src/lib/automation-device.js';
import { attach_split } from '../src/lib/automation-split.js';

/*
 * event() -> mock Chromium event listeners
 */
function event() {
    const listeners = [];
    return {
        listeners,
        addListener: function (listen) { listeners.push(listen); },
    };
}

/*
 * split_browser() -> mock windows, tabs and session storage for the companion adapter
 */
function split_browser() {
    const removed = event();
    const records = {};
    const data = new Map([[1, { id: 1, windowId: 10, index: 0 }], [2, { id: 2, windowId: 10, index: 1 }]]);
    const options = [];
    let sequence = 21;
    const api = {
        storage: { session: {
            get: async function (key) { return structuredClone(key === null ? records : { [key]: records[key] }); },
            set: async function (patch) { Object.assign(records, structuredClone(patch)); },
            remove: async function (key) { delete records[key]; },
        } },
        tabs: {
            onRemoved: removed,
            get: async function (id) {
                if (!data.has(id)) {
                    throw new Error('Missing tab');
                }
                return data.get(id);
            },
            update: async function (id, patch) { Object.assign(data.get(id), patch); },
            remove: async function (id) {
                data.delete(id);
                for (const listen of removed.listeners) {
                    listen(id);
                }
            },
        },
        windows: {
            get: async function () { return { width: 1000, height: 700, left: 20, top: 30 }; },
            create: async function (config) {
                options.push(config);
                const tab = { id: sequence++ };
                data.set(tab.id, tab);
                return { tabs: [tab] };
            },
        },
    };
    return { api, data, records, options };
}

test('companion grants, ownership, origin, restart and expiry are enforced', async function (t) {
    const browser = split_browser();
    const preceding = globalThis.chrome;
    globalThis.chrome = browser.api;
    t.after(function () { globalThis.chrome = preceding; });
    const host = { handlers: {} };
    attach_split(host);
    const owner = { id: 'owner', grants: ['GM_split'] };
    const other = { id: 'other', grants: ['GM_split'] };
    const parent = { frame_id: 0, tab_id: 1, url: 'https://one.example.test/' };
    const address = 'https://two.example.test/fixture';
    await assert.rejects(host.handlers['split.open'](parent, { id: 'owner', grants: [] }, [address]), /grant/);
    await assert.rejects(host.handlers['split.open']({ ...parent, frame_id: 1 }, owner, [address]), /top-level/);
    await assert.rejects(host.handlers['split.open'](parent, owner, ['file:///private']), /HTTP or HTTPS/);
    await assert.rejects(host.handlers['split.open'](parent, owner, [address, { how: 'split' }]), /155/);
    const opened = await host.handlers['split.open'](parent, owner, [address, { side: 'left', data: { sample: 1 } }]);
    assert.equal(opened.how, 'window');
    assert.equal(browser.options[0].left, 20);
    const restarted = { handlers: {} };
    attach_split(restarted);
    const child = { frame_id: 0, tab_id: opened.id, url: address };
    assert.deepEqual(await restarted.handlers['split.data'](child, owner), { id: opened.id, data: { sample: 1 } });
    assert.deepEqual(await restarted.handlers['split.data'](child, owner), { id: opened.id, data: { sample: 1 } });
    assert.equal(await restarted.handlers['split.data']({ ...child, url: 'https://three.example.test/' }, owner), null);
    assert.equal(await restarted.handlers['split.data'](child, other), null);
    assert.equal(await restarted.handlers['split.close']({ ...parent, tab_id: 2 }, owner, [opened.id]), false);
    browser.records['moss_companion_' + opened.id].expires = 0;
    assert.equal(await restarted.handlers['split.data'](child, owner), null);
    await browser.api.tabs.remove(opened.id);
    assert.equal(await restarted.handlers['split.is_open'](parent, owner, [opened.id]), false);
    const right = await restarted.handlers['split.open'](parent, owner, [address, { side: 'right' }]);
    assert.equal(browser.options[1].left, 520);
    await browser.api.tabs.remove(1);
    for (let attempt = 0; attempt < 10 && browser.data.has(right.id); attempt++) {
        await new Promise(function (resolve) { setImmediate(resolve); });
    }
    assert.equal(browser.data.has(right.id), false);
    assert.equal(await restarted.handlers['split.data']({ ...child, tab_id: right.id }, owner), null);
});

test('device emulation does not detach another debugger and clears after interruption', async function (t) {
    const preceding = globalThis.chrome;
    const interrupted = event();
    const calls = [];
    let occupied = true;
    globalThis.chrome = {
        debugger: {
            onDetach: interrupted,
            attach: async function () {
                if (occupied) {
                    throw new Error('Another debugger is attached.');
                }
            },
            detach: async function () { calls.push('detach'); },
            sendCommand: async function (target, method) { calls.push(method); },
        },
        tabs: { reload: async function () { calls.push('reload'); } },
    };
    t.after(function () { globalThis.chrome = preceding; });
    const script = { id: 'owner', grants: ['GM_device'] };
    const host = { handlers: {}, opts: { get_script: async function () { return script; } } };
    attach_device(host);
    const first = { frame_id: 0, tab_id: 1 };
    const second = { frame_id: 0, tab_id: 2 };
    await assert.rejects(host.handlers['device.set'](first, script, ['mobile']), /Another debugger/);
    assert.deepEqual(calls, []);
    occupied = false;
    assert.deepEqual(await host.handlers['device.set'](first, script, ['mobile']), { mode: 'mobile', width: 390, height: 844 });
    assert.equal(host.handlers['device.get'](second, script), null);
    for (const listen of interrupted.listeners) {
        listen({ tabId: 1 });
    }
    assert.equal(host.handlers['device.get'](first, script), null);
    assert.equal(await host.handlers['device.clear'](first, script), null);
    assert.equal(calls.includes('detach'), false);
});

test('without the debugger every device action refuses before it does anything', function (t) {
    const preceding = globalThis.chrome;
    globalThis.chrome = {};
    t.after(function () { globalThis.chrome = preceding; });
    const host = { handlers: {}, opts: {} };
    attach_device(host);
    for (const name of ['control', 'input', 'get', 'set', 'clear']) {
        assert.throws(function () { host.handlers['device.' + name]({ frame_id: 0, tab_id: 1 }, { id: 'a', grants: ['GM_device'] }, []); }, /Nothing was done/, name);
    }
});

test('real input goes only to a tab the script controls, and control is given back', async function (t) {
    const preceding = globalThis.chrome;
    const interrupted = event();
    const calls = [];
    globalThis.chrome = {
        debugger: {
            onDetach: interrupted,
            attach: async function () { calls.push(['attach']); },
            detach: async function () { calls.push(['detach']); },
            sendCommand: async function (target, method, params) { calls.push([method, params.type, params.x, params.text]); },
        },
        tabs: { reload: async function () { calls.push(['reload']); } },
    };
    t.after(function () { globalThis.chrome = preceding; });
    const script = { id: 'owner', grants: ['GM_device'] };
    const host = { handlers: {}, opts: { get_script: async function () { return script; } } };
    attach_device(host);
    const conn = { frame_id: 0, tab_id: 1 };
    const click = [{ type: 'click', x: 5, y: 6 }];
    await assert.rejects(host.handlers['device.input'](conn, script, [click]), /does not control/);
    assert.throws(function () { host.handlers['device.control'](conn, { id: 'x', grants: [] }, [true]); }, /explicit grant/);
    assert.throws(function () { host.handlers['device.control']({ frame_id: 3, tab_id: 1 }, script, [true]); }, /top-level/);
    await host.handlers['device.control'](conn, script, [true]);
    await assert.rejects(host.handlers['device.input'](conn, { id: 'other', grants: ['GM_device'] }, [click]), /does not control/);
    await host.handlers['device.input'](conn, script, [click.concat([{ type: 'key', key: 'Enter' }, { type: 'text', text: 'hi' }])]);
    assert.deepEqual(calls.slice(2), [
        ['Input.dispatchMouseEvent', 'mouseMoved', 5, undefined], ['Input.dispatchMouseEvent', 'mousePressed', 5, undefined], ['Input.dispatchMouseEvent', 'mouseReleased', 5, undefined],
        ['Input.dispatchKeyEvent', 'keyDown', undefined, '\r'], ['Input.dispatchKeyEvent', 'keyUp', undefined, undefined], ['Input.insertText', undefined, undefined, 'hi'],
    ]);
    for (const wrong of [{ type: 'click', x: -1, y: 0 }, { type: 'key', key: 'F13' }, { type: 'eval' }, null]) {
        await assert.rejects(host.handlers['device.input'](conn, script, [[wrong]]));
    }
    assert.equal(await host.handlers['device.control'](conn, script, [false]), false);
    assert.deepEqual(calls.at(-1), ['detach']);
    assert.equal(calls.flat().includes('reload'), false, 'the page was never reloaded');
    await host.handlers['device.control'](conn, script, [true]);
    for (const listen of interrupted.listeners) {
        listen({ tabId: 1 }); // the person pressed Cancel on Chrome's bar
    }
    await assert.rejects(host.handlers['device.input'](conn, script, [click]), /cancelled/);
});

test('a companion closed during navigation still returns a closed handle', async function (t) {
    const browser = split_browser();
    const preceding = globalThis.chrome;
    globalThis.chrome = browser.api;
    t.after(function () { globalThis.chrome = preceding; });
    browser.api.tabs.update = async function (id) {
        await browser.api.tabs.remove(id);
        throw new Error('Tab was closed');
    };
    const host = { handlers: {} };
    attach_split(host);
    const caller = { frame_id: 0, tab_id: 1, url: 'https://one.example.test/' };
    const script = { id: 'owner', grants: ['GM_split'] };
    const opened = await host.handlers['split.open'](caller, script, ['https://two.example.test/', { data: 'sample' }]);
    assert.equal(await host.handlers['split.is_open'](caller, script, [opened.id]), false);
    assert.equal(Object.keys(browser.records).length, 0);
});
