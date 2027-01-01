/*
 * Real-browser check of Moss as a base for other extensions: Moss moves to a new version and
 * keeps everything, news shows in the dashboard, an extension can live on its website only,
 * and one can live in Chrome's side panel.
 */
'use strict';
import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { open_moss, ROOT } from './demo-kit.mjs';

const WEBSITE_ONLY = '// ==Moss==\n// name: Profile chart\n// match: http://127.0.0.1/profile/*\n// ==/Moss==\n' +
    'const chart = document.createElement("canvas"); chart.id = "chart"; document.querySelector("main").append(chart);\n';
const IN_PANEL = '// ==Moss==\n// name: Panel counter\n// match: http://127.0.0.1/*\n// ==/Moss==\n' +
    'const box = document.createElement("div");\nconst button = document.createElement("button");\nbutton.textContent = "Add one";\n' +
    'button.style.cssText = "position:absolute;left:0;top:0;width:200px;height:120px";\nconst root = box.attachShadow({ mode: "closed" });\nroot.append(button);\ndocument.body.append(box);\nlet count = 0;\n' +
    'button.addEventListener("click", function () { count++; document.body.dataset.count = count; });\n' +
    'GM_sidePanel.mirror(root, { title: "Counter", on_show: function (shown) { document.body.dataset.shown = shown; } });\n';

/*
 * put_scripts(page, list) -> add extensions [id, code] to Moss, switched on
 */
export async function put_scripts(page, list) {
    await page.evaluate(async function (items) {
        let { scripts } = await chrome.storage.local.get('scripts');
        while (!scripts) { // a new Moss is still adding its examples
            await new Promise(function (resolve) { setTimeout(resolve, 50); });
            scripts = (await chrome.storage.local.get('scripts')).scripts;
        }
        for (const [id, code] of items) {
            scripts[id] = { id, code, enabled: true, options: {}, source: null };
        }
        await chrome.storage.local.set({ scripts });
        await chrome.runtime.sendMessage({ type: 'sync.wait' });
    }, list);
}

/*
 * side_panel(page) -> { evaluate(code), click(x, y) } for the open side panel
 */
export async function side_panel(page) {
    const cdp = await page.context().newCDPSession(page);
    let target = null;
    for (let i = 0; i < 40 && target === null; i++) {
        const found = await cdp.send('Target.getTargets');
        for (const info of found.targetInfos) {
            if (info.url.endsWith('/src/sidepanel/sidepanel.html')) {
                target = info;
            }
        }
        await page.waitForTimeout(100);
    }
    assert.ok(target, 'the side panel opened');
    const attached = await cdp.send('Target.attachToTarget', { targetId: target.targetId, flatten: false });
    let last = 0;

    /*
     * send(method, params) -> the reply of the side panel's own page
     */
    function send(method, params) {
        last++;
        const id = last;
        return new Promise(function (resolve) {
            cdp.on('Target.receivedMessageFromTarget', function (event) {
                const reply = JSON.parse(event.message);
                if (event.sessionId === attached.sessionId && reply.id === id) {
                    resolve(reply.result);
                }
            });
            void cdp.send('Target.sendMessageToTarget', { sessionId: attached.sessionId, message: JSON.stringify({ id, method, params }) });
        });
    }
    return {
        evaluate: async function (code) { return (await send('Runtime.evaluate', { expression: code, returnByValue: true })).result.value; },
        picture: async function () { return Buffer.from((await send('Page.captureScreenshot', {})).data, 'base64'); },
        click: async function (x, y) {
            for (const type of ['mousePressed', 'mouseReleased']) {
                await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
            }
        },
    };
}

/*
 * check_news(kit) -> a dot on the Moss mark, the news behind it, and none in the popup
 */
async function check_news({ page, home }) {
    await page.goto(home);
    await page.evaluate(async function () {
        // Moss fetches the real news when it starts. Let that end, or it replaces the sample.
        for (let i = 0; i < 50; i++) {
            const { moss_news: kept } = await chrome.storage.local.get('moss_news');
            if (kept && kept.checked_at > 0) {
                break;
            }
            await new Promise(function (resolve) { setTimeout(resolve, 100); });
        }
        await chrome.storage.local.set({ moss_news: { checked_at: Date.now(), seen: [], items: [{ id: 'x', date: '2027-01-02', title: 'Moss <b>grows</b>', text: 'Hello' }] } });
    });
    await page.locator('#moss-mark.has-news').click();
    await page.locator('#news-dialog').getByText('Moss <b>grows</b>', { exact: true }).waitFor();
    await page.locator('#news-dialog .dialog-close').click();
    await page.locator('#moss-mark:not(.has-news)').waitFor();
    await page.goto(new URL('../popup/list.html', home).href);
    assert.equal(await page.locator('.has-news, .news').count(), 0);
    await page.goto(home + '#settings/about');
    await page.locator('#moss-check').click();
    await page.locator('#moss-state').getByText('You have the newest version.').waitFor();
}

/*
 * check_background(kit) -> it is there, moves cheaply, and its switch removes it
 */
async function check_background({ page, home }) {
    await page.goto(home);
    await page.locator('.moss-air').waitFor({ state: 'attached' });
    const seen = await page.evaluate(function () {
        const moved = new Set();
        let count = 0;
        for (const move of document.getAnimations()) {
            if (move.effect.target.closest('.moss-air')) {
                count++;
                for (const frame of move.effect.getKeyframes()) {
                    for (const name of Object.keys(frame)) {
                        moved.add(name);
                    }
                }
            }
        }
        return { count, moved: [...moved] };
    });
    assert.ok(seen.count > 5 && seen.count < 20, 'a few moving parts: ' + seen.count);
    for (const name of seen.moved) {
        assert.ok(['offset', 'computedOffset', 'easing', 'composite', 'transform', 'opacity'].includes(name), 'only cheap movement: ' + name);
    }
    await page.goto(home + '#settings/appearance');
    await page.locator('[id="setting-appearance.ambient"]').uncheck();
    await page.locator('.moss-air').waitFor({ state: 'detached' });
    await page.locator('[id="setting-appearance.ambient"]').check();
    await page.locator('.moss-air').waitFor({ state: 'attached' });
}

/*
 * check_website_only(kit) -> it changes its website, and adds no menu, panel or button elsewhere
 */
async function check_website_only({ page, home, context, origin }) {
    await page.goto(home);
    await put_scripts(page, [['only', WEBSITE_ONLY]]);
    const site = await context.newPage();
    await site.goto(origin + '/profile/me');
    await site.locator('#chart').waitFor({ state: 'attached' });
    const reply = await page.evaluate(function () { return chrome.runtime.sendMessage({ type: 'menu.list', tab_id: -1 }); });
    assert.deepEqual(reply.value, []);
    await site.goto(origin + '/other');
    await site.waitForTimeout(300);
    assert.equal(await site.locator('#chart').count(), 0, 'other pages stay as they are');
    await site.close();
}

/*
 * check_side_panel(kit) -> an extension's page part shows in Chrome's side panel and works there
 */
async function check_side_panel({ page, home, context, origin }) {
    await page.goto(home);
    await put_scripts(page, [['side', IN_PANEL]]);
    const site = await context.newPage();
    await site.goto(origin + '/panel');
    await site.locator('body > div').waitFor({ state: 'attached' });
    // A strict website that stops every click a script made must not stop the panel's own.
    await site.evaluate(function () {
        document.addEventListener('click', function (event) {
            if (!event.isTrusted) {
                event.stopImmediatePropagation();
            }
        }, true);
    });
    await page.evaluate(async function (url) {
        for (const tab of await chrome.tabs.query({})) {
            if (tab.url === url) {
                await chrome.sidePanel.open({ windowId: tab.windowId });
            }
        }
    }, site.url());
    await site.bringToFront();
    await site.locator('body[data-shown=true]').waitFor();
    const side = await side_panel(site);
    await site.waitForTimeout(400);
    await side.click(60, 40);
    await site.locator('body[data-count="1"]').waitFor();
    await site.close();
}

/*
 * check_chat(kit) -> a request lands in the message box of a chat website, unsent, and never over
 * words that are already there
 */
async function check_chat(kit) {
    await kit.page.goto(kit.home);
    for (const [path, expected, words] of [['/chat-editor', 'filled', 'one\ntwo'], ['/chat-plain', 'filled', 'one\ntwo'], ['/chat-busy', 'busy', 'mine']]) {
        const opened = kit.context.waitForEvent('page');
        const answer = kit.page.evaluate(async function (url) {
            const { fill_chat } = await import(chrome.runtime.getURL('src/studio/chat_fill.js'));
            return fill_chat(url, 'one\ntwo');
        }, kit.origin + path);
        const site = await opened;
        assert.equal(await answer, expected, path);
        const found = await site.locator('#box').evaluate(function (box) { return box.value || box.innerText; });
        assert.equal(found, words, path);
        assert.equal(await site.locator('body').getAttribute('data-sent'), null, 'Moss never sends');
        await site.close();
    }
}

/*
 * check_back_button(temp, origin, visits, root) -> a page Chrome kept for the back button works again when
 * the person returns to it, and Chrome lists no error for Moss. A test cannot look inside such a
 * page, so the page visits /alive itself; visits: addresses the server was asked for
 */
export async function check_back_button(temp, origin, visits, root = ROOT) {
    // Test browsers switch that memory off; a person's Chrome has it on.
    const kit = await open_moss(join(temp, 'back-profile'), true, root, ['--disable-back-forward-cache']);
    kit.context.setDefaultTimeout(8000);
    try {
        const list = await kit.context.newPage();
        const id = new URL(kit.home).hostname;
        await list.goto('chrome://extensions/');
        await list.evaluate(function (extension) {
            return chrome.developerPrivate.updateExtensionConfiguration({ extensionId: extension, errorCollection: true });
        }, id);
        await kit.page.goto(kit.home);
        const code = 'GM_addValueChangeListener("n", function () {});\nGM_registerMenuCommand("Hello", function () {});\n' +
            'GM_setValue("n", 1);\nwindow.addEventListener("pageshow", function (event) { if (event.persisted) { setTimeout(async function () { fetch("/alive?" + await GM.getValue("n")); }, 900); } });\n' +
            'document.body.dataset.ran = "yes";\n';
        await put_scripts(kit.page, [['back', '// ==UserScript==\n// @name Back\n// @match http://127.0.0.1/*\n// @grant GM_setValue\n// @grant GM_registerMenuCommand\n// ==/UserScript==\n' + code]]);
        const site = await kit.context.newPage();
        await site.goto(origin + '/first');
        await site.locator('body[data-ran]').waitFor();
        await site.waitForTimeout(500);
        await site.goto(origin + '/second');
        await site.waitForTimeout(500);
        await site.goBack({ waitUntil: 'commit' });
        for (let i = 0; i < 40 && !visits.includes('/alive?1'); i++) {
            await kit.page.waitForTimeout(100);
        }
        const alive = visits.includes('/alive?1');
        const commands = await kit.page.evaluate(async function (url) {
            for (const tab of await chrome.tabs.query({})) {
                if (tab.url === url) {
                    return (await chrome.runtime.sendMessage({ type: 'menu.list', tab_id: tab.id })).value.length;
                }
            }
            return -1;
        }, origin + '/first');
        const errors = await list.evaluate(async function (extension) {
            const info = await chrome.developerPrivate.getExtensionInfo(extension);
            const out = [];
            for (const error of info.runtimeErrors) {
                out.push(error.message);
            }
            return out;
        }, id);
        assert.deepEqual({ errors, alive, commands }, { errors: [], alive: true, commands: 1 });
    } finally {
        await kit.context.close();
    }
}

/*
 * check_reports(temp, reports, origin) -> Moss asks first, shows what it sends, sends only that,
 * and forgets it after a no
 */
async function check_reports(temp, reports, origin) {
    const copy = join(temp, 'moss-reports');
    await mkdir(copy);
    for (const name of ['src', 'icons', 'manifest.json', 'news.json']) {
        await cp(join(ROOT, name), join(copy, name), { recursive: true });
    }
    await writeFile(join(copy, 'src/lib/insights_target.js'), "export const TARGET = { address: '" + origin + "/batch/', key: 'test-key' };\n");
    const kit = await open_moss(join(temp, 'reports-profile'), true, copy);
    kit.context.setDefaultTimeout(8000);
    const { page } = kit;
    try {
        await page.goto(kit.home);
        const kept = function () { return page.evaluate(function () { return chrome.storage.local.get(['moss_insights', 'moss_problems', 'settings']); }); };
        await page.locator('#improve-yes').waitFor();
        await page.waitForTimeout(1500);
        assert.equal((await kept()).moss_insights, undefined, 'nothing is counted before the answer');
        if (process.env.MOSS_SHOTS) {
            await mkdir(process.env.MOSS_SHOTS, { recursive: true });
            await page.screenshot({ path: join(process.env.MOSS_SHOTS, 'reports-ask.png') });
        }
        await page.locator('#improve-yes').click();
        await page.locator('#improve').waitFor({ state: 'hidden' });
        // An error in Moss's own code: a page of Moss that asks its own module for something wrong.
        await page.evaluate(function () {
            void import(chrome.runtime.getURL('src/lib/insights.js')).then(function (module) { return module.events_of('secret words', null, null); });
        });
        await page.goto(kit.home + '#settings/about');
        await page.locator('#moss-problems').getByText('Report', { exact: true }).waitFor();
        await page.mouse.move(300, 300);
        await page.waitForTimeout(2500);
        await page.goto(kit.home + '#settings/general');
        await page.reload();
        await page.goto(kit.home + '#settings/about');
        await page.locator('#waiting-report summary').click();
        if (process.env.MOSS_SHOTS) {
            await page.screenshot({ path: join(process.env.MOSS_SHOTS, 'reports-about.png') });
        }
        const shown = JSON.parse(await page.locator('#waiting-report pre').innerText());
        assert.ok(shown[0].properties.seconds_settings > 0, JSON.stringify(shown));
        // Make that day yesterday, then let the timed job run.
        await page.evaluate(async function () {
            const { moss_insights: saved } = await chrome.storage.local.get('moss_insights');
            const name = new Date(Date.now() - 24 * 3600e3).toISOString().slice(0, 10);
            await chrome.storage.local.set({ moss_insights: { tried_at: 0, days: { [name]: Object.values(saved.days)[0] } } });
        });
        await kit.worker.evaluate(async function () {
            const alarm = (await chrome.alarms.getAll())[0];
            chrome.alarms.onAlarm.dispatch(alarm);
        });
        for (let i = 0; i < 50 && reports.length === 0; i++) {
            await page.waitForTimeout(100);
        }
        assert.equal(reports.length, 1, 'one report arrived');
        assert.equal(/secret|example|http/.test(reports[0]), false, reports[0]);
        assert.match(reports[0], /moss_error.*src\/lib\/insights\.js/);
        await page.locator('[id="setting-insights.on"]').click();
        await page.waitForTimeout(500);
        const after = await kept();
        assert.equal(after.moss_insights, undefined, 'a no deletes what was waiting');
        assert.equal(after.settings['insights.on'], false);
    } finally {
        await kit.context.close();
    }
}

/*
 * check_update(temp) -> Moss moves to a new version by itself, keeping what the person made
 */
async function check_update(temp) {
    const copy = join(temp, 'moss');
    await mkdir(copy);
    for (const name of ['src', 'icons', 'manifest.json', 'news.json']) {
        await cp(join(ROOT, name), join(copy, name), { recursive: true });
    }
    const kit = await open_moss(join(temp, 'update-profile'), true, copy);
    try {
        await kit.page.goto(kit.home);
        await put_scripts(kit.page, [['mine', WEBSITE_ONLY]]);
        await kit.page.evaluate(async function () {
            await chrome.storage.local.set({ settings: { 'editor.font_size': 17 }, 'values:mine': { a: 1 }, moss_update: { ready: '9.0.0', from: '', at: 0, reopen: false } });
        });
        const file = join(copy, 'manifest.json');
        await writeFile(file, (await readFile(file, 'utf8')).replace(/"version": "[^"]+"/, '"version": "9.0.0"'));
        const old = JSON.parse(await readFile(join(ROOT, 'manifest.json'), 'utf8')).version;
        await kit.page.goto(kit.home + '#settings/about');
        // The restart closes this page, sometimes before the click has returned. The new page is the proof.
        const [page] = await Promise.all([
            kit.context.waitForEvent('page', { timeout: 30e3 }),
            kit.page.getByText('Restart Moss to get 9.0.0').click().catch(function () {}),
        ]);
        await page.locator('#news-dialog').getByText('You have Moss 9.0.0').waitFor();
        const kept = await page.evaluate(function () { return chrome.storage.local.get(null); });
        assert.equal(kept.scripts.mine.enabled, true);
        assert.equal(kept.settings['editor.font_size'], 17);
        assert.deepEqual(kept['values:mine'], { a: 1 });
        assert.equal(kept.moss_update.from, old);
        assert.equal(kept.moss_update.ready, '');
    } finally {
        await kit.context.close();
    }
}

/*
 * main() -> run every check
 */
async function main() {
    const temp = await mkdtemp(join(tmpdir(), 'moss-platform-'));
    const reports = [];
    const visits = [];
    const server = createServer(async function (request, response) {
        visits.push(request.url);
        if (request.url === '/batch/') {
            let body = '';
            for await (const chunk of request) {
                body += chunk;
            }
            reports.push(body);
        }
        if (request.url.startsWith('/chat-')) {
            // The box appears a little late, as on real chat websites. The editor takes only a paste.
            const box = { '/chat-editor': '<div id="box" contenteditable="true"></div>', '/chat-plain': '<textarea id="box"></textarea>', '/chat-busy': '<textarea id="box">mine</textarea>' }[request.url];
            response.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><title>Chat</title><style>#box { width: 400px; height: 80px; white-space: pre; }</style><form></form><script>' +
                'document.querySelector("form").onsubmit = function () { document.body.dataset.sent = "yes"; };' +
                'setTimeout(function () { document.querySelector("form").innerHTML = ' + JSON.stringify(box) + '; const box = document.querySelector("#box");' +
                'if (box.isContentEditable) { box.onpaste = function (event) { event.preventDefault(); box.textContent = event.clipboardData.getData("text/plain"); }; box.onbeforeinput = function (event) { event.preventDefault(); }; } }, 700);</script>');
            return;
        }
        response.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><title>Site</title><main><h1>Site</h1></main>');
    });
    await new Promise(function (resolve) { server.listen(0, '127.0.0.1', resolve); });
    let failed = 0;

    /*
     * run(name, check) — one check; a failure does not stop the others
     */
    async function run(name, check) {
        try {
            await check();
            console.log('ok   ' + name);
        } catch (error) {
            failed++;
            console.log('FAIL ' + name + '\n' + error.stack.split('\n').slice(0, 9).join('\n'));
        }
    }
    const kit = { ...await open_moss(join(temp, 'profile'), true), origin: 'http://127.0.0.1:' + server.address().port };
    kit.context.setDefaultTimeout(8000);
    try {
        await run('News in the dashboard only', function () { return check_news(kit); });
        await run('Living background', function () { return check_background(kit); });
        await run('An extension on its website only', function () { return check_website_only(kit); });
        await run('An extension in the side panel', function () { return check_side_panel(kit); });
        await run('A request for a chat website', function () { return check_chat(kit); });
        assert.deepEqual(kit.problems, []);
    } finally {
        await kit.context.close();
    }
    const origin = 'http://127.0.0.1:' + server.address().port;
    await Promise.all([
        run('Moss updates itself and keeps everything', function () { return check_update(temp); }),
        run('Going back to a page', function () { return check_back_button(temp, origin, visits); }),
        run('Reports only after a yes', function () { return check_reports(temp, reports, origin); }),
    ]);
    server.close();
    await rm(temp, { recursive: true, force: true, maxRetries: 5 });
    process.exitCode = failed ? 1 : 0;
}

if (process.argv[1] === import.meta.filename) {
    await main();
}
