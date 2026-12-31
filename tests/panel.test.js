'use strict';
/*
 * Tests for GM_sidePanel: a script shows its page UI in Chrome's side panel.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { export_extension } from '../src/lib/exporter.js';
import { resolve_settings } from '../src/lib/settings.js';
import { fs_sources, read, run_in_vm } from './helpers.js';

const CODE = '// ==UserScript==\n// @name Panel\n// @match *://*/*\n// ==/UserScript==\n' +
    'GM_sidePanel.mirror(document.body, { title: "Panel" });\n';

/*
 * plain(value) -> value copied out of the VM realm, for deepEqual
 */
function plain(value) {
    return JSON.parse(JSON.stringify(value));
}

/*
 * fake_port(name, sender) -> a runtime port whose page side is .emit() and .sent
 */
function fake_port(name, sender) {
    const port = { name, sender, sent: [], message: null, gone: null };
    port.postMessage = function (msg) { port.sent.push(msg); };
    port.onMessage = { addListener: function (fn) { port.message = fn; } };
    port.onDisconnect = { addListener: function (fn) { port.gone = fn; } };
    port.emit = function (msg) { port.message(msg); };
    return port;
}

/*
 * last(list) -> its last item, as plain data
 */
function last(list) {
    return plain(list[list.length - 1]);
}

test('the side panel shows the active tab\'s panel and sends clicks back', async function () {
    let connect = null;
    const chrome = {
        runtime: {
            onConnect: { addListener: function (fn) { connect = fn; } },
            getURL: function (path) { return 'chrome-extension://moss/' + path; },
        },
        tabs: { create: async function () {} },
        sidePanel: { open: async function () { throw new Error('no user gesture'); } },
    };
    const host = run_in_vm(read('src/shared/host/core.js') + '\n' + read('src/shared/host/panel.js'), { chrome }).moss_host({
        get_script: async function () { return { id: 's', name: 'T', grants: [], connect: [] }; },
    });
    const pushed = [];
    const conn = host.attach({ script_id: 's', tab_id: 4, send: function (msg) { pushed.push(plain(msg)); } });
    assert.equal(await host.handle(conn, 'panel.register', ['Follow Me']), false, 'no side panel yet');

    const fake = fake_port('moss-sidepanel', { tab: { id: 4 }, url: 'https://evil.test/' });
    connect(fake);
    assert.equal(fake.message, null, 'a web page cannot pretend to be the side panel');

    const side = fake_port('moss-sidepanel', { url: 'chrome-extension://moss/src/sidepanel/sidepanel.html' });
    connect(side);
    side.emit({ watch: 4 });
    assert.deepEqual(last(side.sent), { panels: [{ key: conn.key, title: 'Follow Me' }], showing: conn.key });
    assert.deepEqual(last(pushed), { push: 'panel', shown: true });

    await host.handle(conn, 'panel.render', ['<b data-moss-id="m0">hi</b>']);
    assert.deepEqual(last(side.sent), { render: { key: conn.key, html: '<b data-moss-id="m0">hi</b>' } });
    side.emit({ event: { id: 'm0', type: 'click' } });
    assert.deepEqual(last(pushed), { push: 'panel_event', event: { id: 'm0', type: 'click' } });

    side.emit({ watch: 8 });
    assert.deepEqual(last(side.sent), { panels: [], showing: null }, 'another tab has no panel');
    assert.deepEqual(last(pushed), { push: 'panel', shown: false });
    await assert.rejects(host.handle(conn, 'panel.open', []), /click/);

    side.emit({ watch: 4 });
    host.detach(conn);
    assert.deepEqual(last(side.sent), { panels: [], showing: null }, 'the page went away');
});

test('an export has the side panel only when the script uses it', async function () {
    const settings = resolve_settings({});
    const made = {};
    for (const [name, code] of [['with', CODE], ['without', CODE.replace(/GM_sidePanel.*\n/, 'document.title = "x";\n')]]) {
        made[name] = await export_extension({ id: 's', code, options: {} }, { sources: fs_sources(), settings, choices: {} });
    }
    assert.ok(made.with.manifest.permissions.includes('sidePanel'));
    assert.equal(made.with.manifest.side_panel.default_path, 'sidepanel/sidepanel.html');
    const paths = [];
    for (const file of made.with.files) {
        paths.push(file.path);
    }
    assert.ok(paths.includes('sidepanel/frame.js'));
    assert.equal(made.without.manifest.side_panel, undefined);
    assert.equal(made.without.manifest.permissions, undefined);
});
