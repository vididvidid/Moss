'use strict';

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { PAGES, route_fixtures, start_fixtures } from './userscript-fixtures.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.MOSS_PLAYWRIGHT || 'playwright');

/*
 * condition(test, message) -> retry an asynchronous browser observation
 */
async function condition(test, message) {
    const end = Date.now() + 6000;
    while (Date.now() < end) {
        const result = await test();
        if (result) {
            return result;
        }
        await setTimeout(100);
    }
    throw new Error(message);
}

/*
 * sync_dashboard(dashboard) -> wait for the real worker registrations
 */
async function sync_dashboard(dashboard) {
    const result = await dashboard.evaluate(async function () {
        await chrome.runtime.sendMessage({ type: 'sync.wait' });
        return chrome.runtime.sendMessage({ type: 'status' });
    });
    assert.ok(result.ok);
    assert.equal(result.value.user_scripts, true);
    assert.deepEqual(result.value.sync_status.errors, {});
}

/*
 * menu_command(dashboard, page, caption) -> wait for the command on that tab
 */
async function menu_command(dashboard, page, caption) {
    return condition(async function () {
        const commands = await dashboard.evaluate(async function (url) {
            let tab_id;
            for (const tab of await chrome.tabs.query({})) {
                if (tab.url === url) {
                    tab_id = tab.id;
                }
            }
            const reply = await chrome.runtime.sendMessage({ type: 'menu.list', tab_id: tab_id });
            return reply.value;
        }, page.url());
        for (const item of commands || []) {
            if (item.caption.includes(caption)) {
                return item;
            }
        }
        return null;
    }, 'Missing userscript menu command: ' + caption);
}

/*
 * call_menu(dashboard, command) -> invoke the same command endpoint as the popup
 */
async function call_menu(dashboard, command) {
    const result = await dashboard.evaluate(function (item) {
        return chrome.runtime.sendMessage({ type: 'menu.run', conn: item.conn, id: item.id });
    }, command);
    assert.ok(result.ok);
}

/*
 * click_followme_control(cdp, selector, label) -> click a named control in the closed panel
 */
async function click_followme_control(cdp, selector, label) {
    await condition(async function () {
        const { root } = await cdp.send('DOM.getDocument', { depth: 0 });
        const found = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '[data-followme="panel"]' });
        if (!found.nodeId) {
            return false;
        }
        const panel = await cdp.send('DOM.describeNode', { nodeId: found.nodeId, depth: 1, pierce: true });
        const shadow = panel.node.shadowRoots[0];
        const { object } = await cdp.send('DOM.resolveNode', { backendNodeId: shadow.backendNodeId });
        const reply = await cdp.send('Runtime.callFunctionOn', {
            objectId: object.objectId,
            functionDeclaration: 'function (selector, label) { for (const el of this.querySelectorAll(selector)) { if (el.textContent.trim() === label) { el.click(); return true; } } return false; }',
            arguments: [{ value: selector }, { value: label }],
            returnByValue: true,
            userGesture: true,
        });
        return reply.result.value;
    }, 'Missing followMe panel control: ' + label);
}

/*
 * import_script(dashboard, path) -> load a userscript through the normal file input
 */
async function import_script(dashboard, path) {
    const source = await readFile(path, 'utf8');
    const marker = /^\/\/\s*(?:@name\s+|name:\s*)(.+)$/m.exec(source);
    assert.ok(marker, path);
    await dashboard.goto(new URL('../dashboard/index.html', dashboard.url()).href);
    await dashboard.locator('#import-file').setInputFiles(path);
    await dashboard.waitForFunction(function (name) {
        const code = document.querySelector('#code');
        return code && code.value.includes(name);
    }, marker[1].trim());
}

/*
 * run_script(context, dashboard, test) -> import, enable, exercise, disable one script
 */
async function run_script(context, dashboard, test) {
    await import_script(dashboard, test.path);
    const enabled = dashboard.locator('#enabled');
    const page = await context.newPage();
    try {
        await enabled.check();
        await sync_dashboard(dashboard);
        await page.goto(test.url);
        await test.check(page);
        const result = await dashboard.evaluate(function () {
            return chrome.runtime.sendMessage({ type: 'status' });
        });
        assert.deepEqual(result.value.script_errors, {});
        console.log('PASS ' + test.name);
    } catch (error) {
        const result = await dashboard.evaluate(function () {
            return chrome.runtime.sendMessage({ type: 'status' });
        }).catch(function () { return null; });
        console.error('Failed userscript check: ' + test.name, result && result.value && result.value.script_errors);
        throw error;
    } finally {
        await page.close();
        await enabled.uncheck();
        await sync_dashboard(dashboard);
    }
}

/*
 * followme_handoff(dashboard, page) -> play a two-origin activity and return the child's result
 */
async function followme_handoff(dashboard, page, mode = 'success') {
    const sites = {
        parent: { url: PAGES.follow, name: 'Cross-site fixture' },
        child: { url: PAGES.follow_child, name: 'Read from companion' },
    };
    const defaults = { place: 'screen', repeat: 1, before: [], after: [], pause_ms: 0, jitter_ms: 0, enabled: true };
    const activities = {
        parent: [
            { ...defaults, id: 'side', action: 'side', side_activity: 'child', side_how: 'window', side_timeout_ms: 6000 },
            { ...defaults, id: 'paste', action: 'type', x: 35, y: 107, text: '{answer}', type_mode: 'paste', clear_first: true },
        ],
        child: [{ ...defaults, id: 'read', action: 'read', x: 20, y: 17, var_name: 'answer' }],
    };
    if (mode === 'failed') {
        activities.child[0].read_pattern = '/^not in this fixture$/';
    } else if (mode !== 'success') {
        activities.child[0].before = [{ kind: 'wait', value: '3500', timeout_ms: 5000, on_timeout: 'stop' }];
    }
    const values = { fm_prefs: { open: true, last_activity: 'parent' }, fm_activities: {} };
    for (const [id, site] of Object.entries(sites)) {
        values.fm_activities[id] = {
            id, name: site.name, site: new URL(site.url).origin, start_url: site.url, pages: site.url,
            loops: 1, need_online: false, steps: activities[id], updated_at: Date.now(),
        };
    }
    // A person starts in the Simple view, where Saved data is not shown, and opens All options.
    const saved_data = dashboard.locator('[data-tab="values"]');
    const all_options = dashboard.getByRole('button', { name: 'All options', exact: true });
    await all_options.waitFor();
    if (mode === 'success') {
        assert.equal(await saved_data.isVisible(), false, 'the Simple view comes first');
        assert.match(await dashboard.locator('#code').inputValue(), /follow/i, 'the right extension is open');
        assert.equal(await dashboard.locator('#enabled').isChecked(), true, 'it is on');
    }
    await all_options.click();
    await saved_data.waitFor();
    console.log('     Followed Simple, All options, Saved data: ' + mode);
    await saved_data.click();
    await dashboard.locator('#values').fill(JSON.stringify(values));
    await dashboard.locator('#values-save').click();
    await dashboard.getByText(/^Values saved/).waitFor();
    await page.reload();
    const cdp = await page.context().newCDPSession(page);
    try {
        const pending = page.context().waitForEvent('page');
        await click_followme_control(cdp, 'button', '▶ Play');
        const child = await pending;
        if (mode === 'success') {
            await page.waitForFunction(function () {
                return document.querySelector('#handoff').value === 'Answer from companion';
            });
        } else if (mode === 'cancel') {
            await page.keyboard.press('Escape');
        } else if (mode === 'manual') {
            await child.close();
        }
        await condition(async function () {
            return dashboard.evaluate(async function () {
                const session = await chrome.storage.session.get(null);
                for (const key of Object.keys(session)) {
                    if (key.startsWith('moss_companion_')) {
                        return false;
                    }
                }
                const local = await chrome.storage.local.get(null);
                for (const [key, value] of Object.entries(local)) {
                    if (key.startsWith('values:') && value.fm_jobs && Object.keys(value.fm_jobs).length) {
                        return false;
                    }
                }
                return true;
            });
        }, 'FollowMe left a companion or a job after ' + mode);
        assert.equal(child.isClosed(), true);
        if (mode !== 'success') {
            assert.equal(await page.locator('#handoff').inputValue(), '');
        }
    } finally {
        await cdp.detach();
        await dashboard.locator('[data-tab="code"]').click();
    }
}

/*
 * daily_cases(root, dashboard, fixtures) -> site and API checks for the local checkout
 */
function daily_cases(root, dashboard, fixtures) {
    return [
        { name: 'Codeforces print control', path: join(root, 'codeforcesPrint/codeforcesPrint.js'), url: PAGES.codeforces,
            check: async function (page) {
                const button = page.locator('.cf-icpc-print-btn');
                await button.waitFor();
                assert.equal(await button.count(), 1);
                const popup = page.waitForEvent('popup');
                await button.click();
                const print = await popup;
                try {
                    await print.getByText('Example statement').waitFor();
                    await print.getByRole('button', { name: 'Print / Save PDF' }).waitFor();
                } finally {
                    await print.close();
                }
            } },
        { name: 'WhatsApp image rotation', path: join(root, 'whatsappRotate/whatsappRotate.js'), url: PAGES.whatsapp,
            check: async function (page) {
                await page.locator('button.wa-rotate-btn[title^="Rotate right"]').click();
                assert.equal(await page.locator('#photo').evaluate(function (el) { return el.style.rotate; }), '90deg');
            } },
        { name: 'AiUtil panel and menu', path: join(root, 'AiUtil/AiUtil.js'), url: PAGES.ai,
            check: async function (page) {
                await page.locator('#ai-exporter-rail').waitFor({ state: 'attached' });
                await menu_command(dashboard, page, 'Reset Panel Position');
            } },
        { name: 'YouTube Notes page-world API and GM menu relay', path: join(root, 'youtubenotes/youtubenotes.js'), url: PAGES.youtube,
            check: async function (page) {
                await page.waitForFunction(function () { return typeof window.YTNotes === 'object'; });
                await menu_command(dashboard, page, 'Watched/notes stats');
                await call_menu(dashboard, await menu_command(dashboard, page, 'Gist sync settings'));
                await page.locator('.ytnotes-gist-panel-open').waitFor();
            } },
        { name: 'Monk early CSP and settings', path: join(root, 'monk/monk.js'), url: PAGES.monk,
            check: async function (page) {
                await page.locator('#monk-pill').waitFor();
                assert.equal(await page.evaluate(function () { return window.page_script_ran; }), undefined);
                await page.locator('#monk-pill').click();
                await page.locator('#monk-panel').waitFor();
            } },
        { name: 'Gmail OTP synthetic feed and autofill', path: join(root, 'gmailOtp/gmailOtp.js'), url: PAGES.otp,
            check: async function (page) {
                await page.getByRole('button', { name: 'Get code from Gmail' }).click();
                await page.waitForFunction(function () {
                    return document.querySelector('[autocomplete="one-time-code"]').value === '428691';
                });
                assert.ok(fixtures.state.atom_requests > 0);
                await menu_command(dashboard, page, 'Gmail OTP: get code now');
            } },
        { name: 'followMe desktop record/replay and two-site return', path: join(root, 'followMe/followMe.moss'), url: PAGES.follow,
            check: async function (page) {
                await menu_command(dashboard, page, 'followMe: open');
                await page.keyboard.press('Alt+Shift+p');
                await page.locator('[data-followme="panel"]').waitFor({ state: 'attached' });
                const cdp = await page.context().newCDPSession(page);
                page.once('dialog', function (dialog) { return dialog.accept('Local activity fixture'); });
                await click_followme_control(cdp, 'button', '＋ New activity');
                await page.locator('[data-followme="picker"]').waitFor({ state: 'attached' });
                const rect = await page.locator('#target').boundingBox();
                await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2);
                await page.locator('[data-followme="picker"]').waitFor({ state: 'detached' });
                await click_followme_control(cdp, 'label', 'Only play with internet');
                await click_followme_control(cdp, 'button', '▶ Play');
                await page.getByRole('button', { name: 'Clicked by fixture' }).waitFor();
                await cdp.detach();
                for (const mode of ['success', 'cancel', 'failed', 'manual']) {
                    await followme_handoff(dashboard, page, mode);
                }
            } },
        { name: 'mailForward synthetic baseline and dry run', path: join(root, 'mailForward/mailForward.moss'), url: PAGES.forward,
            check: async function (page) {
                const lines = [];
                page.on('console', function (msg) { lines.push(msg.text()); });
                const check = await menu_command(dashboard, page, 'mailForward: check now');
                await call_menu(dashboard, check);
                await condition(function () { return lines.join('\n').includes('starting point set at uid 1'); }, 'No initial mail baseline');
                fixtures.state.uid = 2;
                await call_menu(dashboard, check);
                await condition(function () { return lines.join('\n').includes('dry run, would forward 1 message(s)'); }, 'No dry-run result');
                assert.ok(fixtures.state.actions.length >= 2);
                for (const action of fixtures.state.actions) {
                    assert.equal(action, 'MessageList');
                }
            } },
    ];
}

/*
 * public_cases(dir, dashboard) -> assertions for two unmodified public userscripts
 */
function public_cases(dir, dashboard) {
    return [
        { name: 'Public Universal Dark Theme', path: join(dir, 'universal.user.js'), url: PAGES.generic + 'universal',
            check: async function (page) {
                const menu = await menu_command(dashboard, page, 'Hide Buttons');
                await page.getByRole('button', { name: 'Exclude', exact: true }).waitFor();
                assert.equal(await page.locator('body').evaluate(function (el) { return getComputedStyle(el).backgroundColor; }), 'rgb(0, 0, 0)');
                await call_menu(dashboard, menu);
                await page.reload();
                await menu_command(dashboard, page, 'Show Buttons');
                await page.getByRole('button', { name: 'Exclude', exact: true }).waitFor({ state: 'hidden' });
            } },
        { name: 'Public Dark Mode Toggle, modern GM.addStyle and early metadata', path: join(dir, 'modern.user.js'), url: PAGES.generic + 'modern',
            check: async function (page) {
                await page.evaluate(function () { localStorage.darkMode = 'true'; });
                await page.reload();
                await page.waitForFunction(function () {
                    for (const element of document.querySelectorAll('style')) {
                        if (element.textContent.includes('invert(')) {
                            return true;
                        }
                    }
                    return false;
                });
            } },
    ];
}

/*
 * portable_check(context, first, origin) -> verify actual GM APIs in two tabs
 */
async function portable_check(context, first, origin) {
    const second = await context.newPage();
    try {
        await second.goto(origin + '/portable/second');
        await first.locator('html[data-portable="resource:xhr"]').waitFor({ state: 'attached' });
        await second.locator('html[data-portable="resource:xhr"]').waitFor({ state: 'attached' });
        assert.equal(await first.evaluate(function () { return window.sawEarly; }), 'started');
        assert.equal(await first.frameLocator('iframe').locator('html[data-portable]').count(), 0);
        await first.getByRole('button', { name: 'Write value' }).click();
        await first.locator('html[data-saved="yes"]').waitFor({ state: 'attached' });
        await second.locator('html[data-remote-count="42"]').waitFor({ state: 'attached' });
        await second.goto(origin + '/portable/excluded');
        assert.equal(await second.locator('html[data-portable]').count(), 0);
    } finally {
        await second.close();
    }
}

/*
 * fire_check(context, dashboard, worker, daily) -> verify wipes within the disposable profile
 */
async function fire_check(context, dashboard, worker, daily) {
    await import_script(dashboard, join(daily, 'fireButton/fireButton.js'));
    await dashboard.bringToFront();
    await dashboard.locator('#enabled').click();
    await setTimeout(1200);
    const helper = join(ROOT, 'tools/browser-keys.py');
    execFileSync('python3', [helper, 'Tab']);
    execFileSync('python3', [helper, 'Return']);
    await dashboard.waitForFunction(async function () {
        return chrome.permissions.contains({ permissions: ['history', 'tabs', 'browsingData'] });
    });
    await sync_dashboard(dashboard);

    const target_url = 'https://burn.example.test/fixture';
    const control_url = 'https://keep.example.test/fixture';
    const control = await context.newPage();
    await control.goto(control_url);
    await control.evaluate(function () { localStorage.setItem('marker', 'control'); });
    const target = await context.newPage();
    await target.goto(target_url);
    await target.evaluate(function () { localStorage.setItem('marker', 'target'); });
    await target.bringToFront();
    const burn_tab = await menu_command(dashboard, target, 'Burn this tab');
    const target_closed = target.waitForEvent('close');
    await call_menu(dashboard, burn_tab);
    await target_closed;
    await dashboard.waitForFunction(async function () {
        return (await chrome.history.search({ text: 'burn.example.test', maxResults: 100 })).length === 0;
    });
    assert.equal(await control.evaluate(function () { return localStorage.getItem('marker'); }), 'control');
    const recheck = await context.newPage();
    await recheck.goto(target_url);
    assert.equal(await recheck.evaluate(function () { return localStorage.getItem('marker'); }), null);
    console.log('PASS Fire Button tab wipe preserves another origin');

    const burn_all = await menu_command(dashboard, recheck, 'Burn all');
    const control_closed = control.waitForEvent('close');
    const fresh = context.waitForEvent('page');
    // The command deliberately closes the dashboard in this disposable profile.
    await call_menu(dashboard, burn_all).catch(function () {});
    await control_closed;
    const page = await fresh;
    await condition(async function () {
        return context.pages().length === 1 && await worker.evaluate(async function () {
            return (await chrome.history.search({ text: 'keep.example.test', maxResults: 100 })).length === 0;
        });
    }, 'Fire Button did not clear the synthetic history and leave one fresh tab');
    await page.goto(control_url);
    assert.equal(await page.evaluate(function () { return localStorage.getItem('marker'); }), null);
    console.log('PASS Fire Button all-tab wipe in disposable profile');
}

/*
 * main() -> exercise third-party userscripts in a temporary browser profile
 */
async function main() {
    const args = parseArgs({ allowPositionals: true, options: { fire: { type: 'boolean' } } });
    const [daily, public_dir] = args.positionals;
    if (!daily || args.positionals.length > 2) {
        throw new Error('Usage: npm run test:userscripts -- <DailyScripts checkout> [public userscript directory] [--fire]');
    }
    const temp = await mkdtemp(join(tmpdir(), 'moss-userscripts-'));
    const fixtures = await start_fixtures(temp);
    let context;
    try {
        context = await chromium.launchPersistentContext(join(temp, 'profile'), {
            executablePath: process.env.MOSS_CHROMIUM,
            channel: 'chromium',
            headless: false,
            args: [
                '--load-extension=' + ROOT, '--disable-extensions-except=' + ROOT, '--no-proxy-server',
                '--host-resolver-rules=MAP mail.google.com 127.0.0.1:' + fixtures.port +
                    ', MAP mail.sthithaquantum.com 127.0.0.1:' + fixtures.port + ', MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
                '--ignore-certificate-errors-spki-list=' + fixtures.pin,
            ],
        });
        context.setDefaultTimeout(7000);
        await route_fixtures(context);
        const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
        const base = 'chrome-extension://' + new URL(worker.url()).hostname;
        const settings = await context.newPage();
        await settings.goto('chrome://extensions/?id=' + new URL(worker.url()).hostname);
        await settings.locator('#allow-user-scripts cr-toggle').click();
        const dashboard = await context.newPage();
        await dashboard.goto(base + '/src/dashboard/index.html');
        const generated = join(temp, 'portable.user.js');
        const probe = await readFile(join(ROOT, 'tests/fixtures/userscripts/portable.user.js'), 'utf8');
        await writeFile(generated, probe.replaceAll('__FIXTURE_ORIGIN__', fixtures.origin));
        await run_script(context, dashboard, {
            name: 'Portable Tampermonkey APIs, frames, excludes and cross-tab values', path: generated,
            url: fixtures.origin + '/portable/first',
            check: async function (page) { await portable_check(context, page, fixtures.origin); },
        });
        for (const test of daily_cases(resolve(daily), dashboard, fixtures)) {
            await run_script(context, dashboard, test);
        }
        if (public_dir) {
            for (const test of public_cases(resolve(public_dir), dashboard)) {
                await run_script(context, dashboard, test);
            }
        }
        if (args.values.fire) {
            await fire_check(context, dashboard, worker, resolve(daily));
        }
    } finally {
        if (context) {
            await context.close();
        }
        fixtures.local.close();
        fixtures.secure.close();
        await rm(temp, { recursive: true, force: true });
    }
}

await main();
