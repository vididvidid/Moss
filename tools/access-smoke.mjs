'use strict';
/*
 * Moss and a test copy of it without the debugger permission, one after the other in the same
 * profile: what Chrome warns about, what still works, and that nothing is lost on the way there and
 * back. The copy comes from tools/no-debugger.mjs and is thrown away. See demo-kit.mjs.
 */
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { open_moss } from './demo-kit.mjs';
import { moss_files, without_debugger, write_files } from './no-debugger.mjs';
import { put_scripts } from './platform-smoke.mjs';

const SITE = 'https://device.test/';
const HEAD = '// ==UserScript==\n// @name NAME\n// @match https://device.test/*\n// @grant GM_device\n// ==/UserScript==\n';
const SCRIPTS = [
    ['site', '// ==Moss==\n// name: Site\n// match: https://device.test/*\n// ==/Moss==\ndocument.body.dataset.site = "yes";\n'],
    // Uses it without asking whether it is there: it must not start halfway.
    ['needs', HEAD.replace('NAME', 'Needs') + 'document.body.dataset.half = "yes";\nGM_device.get().then(function () { document.body.dataset.needs = "yes"; });\n'],
    ['asks', HEAD.replace('NAME', 'Asks') + 'document.body.dataset.asks = typeof GM_device === "undefined" ? "without" : "with";\n'],
];
const temp = await mkdtemp(join(tmpdir(), 'moss-access-'));
const folder = join(temp, 'moss');

/*
 * look(first) -> what happened with the files that are in the folder now
 */
async function look(first) {
    const { context, page, home, problems } = await open_moss(join(temp, 'profile'), true, folder);
    try {
        context.setDefaultTimeout(8000);
        await context.route(/^https:/, async function (route) { await route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Device</title><body>Device' }); });
        await page.goto(home);
        if (first) {
            await put_scripts(page, SCRIPTS);
            await page.evaluate(function () { return chrome.storage.local.set({ 'values:site': { kept: 1 } }); });
        }
        await page.evaluate(function () { return chrome.runtime.sendMessage({ type: 'sync.wait' }); });
        const site = await context.newPage();
        const said = [];
        site.on('console', function (message) { said.push(message.text()); });
        site.on('pageerror', function (error) { said.push(error.message); });
        await site.goto(SITE);
        await site.locator('body[data-site][data-asks]').waitFor();
        await site.waitForTimeout(500);
        const ran = await site.evaluate(function () { return { ...document.body.dataset }; });
        const state = await page.evaluate(async function () {
            const kept = await chrome.storage.local.get(['scripts', 'values:site']);
            const codes = {};
            for (const id of ['site', 'needs', 'asks']) {
                codes[id] = kept.scripts[id].code;
            }
            return {
                warnings: await new Promise(function (resolve) { chrome.management.getPermissionWarningsByManifest(JSON.stringify(chrome.runtime.getManifest()), resolve); }),
                permissions: chrome.runtime.getManifest().permissions, codes, values: kept['values:site'],
            };
        });
        assert.deepEqual(problems, []);
        return { ran, said: said.join('\n'), ...state };
    } finally {
        await context.close();
    }
}

try {
    const files = await moss_files();
    const wanted = {};
    for (const [id, code] of SCRIPTS) {
        wanted[id] = code;
    }
    await write_files(files, folder);
    const full = await look(true);
    assert.deepEqual(full.ran, { site: 'yes', half: 'yes', needs: 'yes', asks: 'with' });
    await write_files(without_debugger(files), folder);
    const less = await look(false);
    assert.deepEqual(less.ran, { site: 'yes', asks: 'without' }, 'a script that needs it does not start halfway');
    assert.match(less.said, /GM_device is not available here, so this script was not started/);
    await write_files(files, folder);
    const again = await look(false);
    assert.deepEqual(again.ran, full.ran, 'back to how it was');
    for (const state of [full, less, again]) {
        assert.deepEqual([state.codes, state.values], [wanted, { kept: 1 }], 'nothing is lost');
    }
    assert.equal(full.permissions.length, less.permissions.length + 1);
    console.log('     Chrome warns, Moss:         ' + full.warnings.join(' | '));
    console.log('     Chrome warns, without it:   ' + less.warnings.join(' | '));
    console.log('ok   Without the debugger, websites still work, devices say so, and nothing is lost');
} finally {
    await rm(temp, { recursive: true, force: true, maxRetries: 5 });
}
