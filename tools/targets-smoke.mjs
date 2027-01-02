'use strict';
/*
 * Hide stays on the part it was made for. In a real side panel a part is picked by pointing at it,
 * and then the page changes around it in eight ways (tests/fixtures/targets.mjs), first with Moss and
 * then with the exported extension alone. A part that Moss cannot tell apart is only tried once.
 * Also: what was said about a page goes away with it, and the popup stops one extension without
 * losing what someone typed.
 *
 * See demo-kit.mjs for the environment. MOSS_ONLY=id,class,place,stop runs only those parts.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { page_of, states } from '../tests/fixtures/targets.mjs';
import { open_moss, ROOT } from './demo-kit.mjs';
import { open_panel } from './panel-kit.mjs';

const SAY = 'document.querySelector("#blocks-say").textContent';
const SETTLED = 1500; // longer than the page's own late change

const site_state = { now: states('id')[0] };
const server = createServer(function (request, response) {
    response.setHeader('content-type', 'text/html; charset=utf-8');
    response.setHeader('cache-control', 'no-store');
    response.end(request.url === '/other' ? '<!doctype html><title>Other</title><h1>Other</h1>' : page_of(site_state.now));
});
await new Promise(function (resolve) { server.listen(0, '127.0.0.1', resolve); });
const origin = 'http://127.0.0.1:' + server.address().port;
const temp = await mkdtemp(join(tmpdir(), 'moss-targets-'));

/*
 * hidden_on(site) -> the headings of the sections that are not shown, joined with "+"
 */
function hidden_on(site) {
    return site.evaluate(function () {
        const names = [];
        for (const part of document.querySelectorAll('section')) {
            if (getComputedStyle(part).display === 'none') {
                names.push(part.dataset.title);
            }
        }
        return names.join('+');
    });
}

/*
 * open_popup(kit, site) -> the toolbar popup in a tab of its own, told which website is open
 */
async function open_popup(kit, site) {
    const popup = await kit.context.newPage();
    await popup.addInitScript(function () {
        const query = chrome.tabs.query.bind(chrome.tabs);
        chrome.tabs.query = function (wanted) { return query(wanted.active ? { url: 'http://127.0.0.1/*' } : wanted); };
    });
    await popup.goto(new URL('../popup/list.html', kit.home).href);
    await site.bringToFront();
    return popup;
}

/*
 * pick_hide(kit, site) -> the panel, once Hide has been given the section called Suggestions
 */
async function pick_hide(kit, site) {
    const popup = await open_popup(kit, site);
    await popup.locator('#new-here').click();
    await site.bringToFront();
    const panel = await open_panel(kit.page, /index\.html\?new=.*&tab=\d+/);
    await panel.until('document.querySelector("#new-extension[open] [data-recipe]") !== null', 'The choices show');
    await panel.run('setTimeout(function () { document.querySelector("#new-blocks").click(); }, 0)');
    await panel.until('document.querySelector("#blocks-work") !== null && document.querySelector("#blocks-work").offsetParent !== null', 'The blocks show');
    await panel.run('document.querySelector("[data-add=hide]").click()');
    await panel.run('document.querySelector("[data-step=hide] [data-key$=pick]").click()');
    await panel.until('/Now press/.test(' + SAY + ')', 'The website can be pointed at');
    await site.waitForTimeout(300);
    await site.locator('section[data-title=Suggestions]').click({ position: { x: 8, y: 8 }, force: true });
    return panel;
}

/*
 * walk(site, kind, panel) — every way the page can change, and what is hidden in the end. panel: null
 * when the extension runs alone
 */
async function walk(site, kind, panel) {
    for (const state of states(kind)) {
        site_state.now = state;
        await site.reload();
        if (panel !== null) {
            await panel.until('!/picked is hidden/.test(' + SAY + ') || ' + (state.hidden !== ''), state.name + ': no success for a part that is not there');
        }
        await site.waitForTimeout(SETTLED);
        assert.equal(await hidden_on(site), state.hidden, kind + ', ' + state.name);
        if (panel !== null) {
            const good = state.hidden !== '';
            await panel.until('!/Loading|Checking/.test(' + SAY + ')', 'The look ends');
            assert.equal(/picked is hidden/.test(await panel.run(SAY)), good, kind + ', ' + state.name + ': ' + await panel.run(SAY));
        }
    }
    site_state.now = states(kind)[0];
}

/*
 * alone(kind, code) — the exported extension in a browser without Moss
 */
async function alone(kind, code) {
    const file = join(temp, kind + '.moss');
    const folder = join(temp, kind + '-export');
    await writeFile(file, code);
    execFileSync(process.execPath, ['tools/moss.js', 'build', file, '--out', folder], { cwd: ROOT });
    const { chromium } = await import(process.env.MOSS_PLAYWRIGHT ? process.env.MOSS_PLAYWRIGHT + '/index.mjs' : 'playwright');
    const context = await chromium.launchPersistentContext(join(temp, kind + '-alone'), {
        executablePath: process.env.MOSS_CHROMIUM, channel: process.env.MOSS_CHROMIUM ? undefined : 'chromium', headless: false,
        args: ['--load-extension=' + folder, '--disable-extensions-except=' + folder],
    });
    try {
        const site = await context.newPage();
        await site.goto(origin + '/');
        await walk(site, kind, null);
    } finally {
        await context.close();
    }
}

/*
 * sure(kind) — a part with a name of its own is remembered, in Moss and alone
 */
async function sure(kind) {
    site_state.now = states(kind)[0];
    const kit = await open_moss(join(temp, kind), true);
    let code;
    try {
        kit.context.setDefaultTimeout(10000);
        await kit.page.goto(kit.home);
        await kit.page.locator('#extensions').waitFor();
        const site = await kit.context.newPage();
        await site.goto(origin + '/');
        const panel = await pick_hide(kit, site);
        await panel.until('document.querySelector("[data-step=hide] [data-key$=pick]").textContent === "Box"', 'The part is chosen');
        assert.equal(await panel.run('document.activeElement.dataset.key'), '0 0 pick', 'the keyboard is back on the block');
        await panel.run('document.querySelector("#blocks-try").click()');
        await panel.until('/What you picked is hidden/.test(' + SAY + ')', 'It works');
        code = await panel.run('document.querySelector("#code").value');
        assert.ok(!code.includes('Suggestions'), 'the words on the page are not kept');
        await walk(site, kind, panel);

        // Gone to another page, the success is gone at once; leaving the rule off is one press.
        await site.reload();
        await panel.until('/What you picked is hidden/.test(' + SAY + ')', 'It works again');
        await site.locator('a').click();
        await panel.until('/not on this page/.test(' + SAY + ')', 'The other page is not called a success');
        await panel.run('document.querySelector("[data-step=hide] [data-key$=off]").click()');
        await panel.until('!/keep_hidden\\("/.test(document.querySelector("#code").value) && /without errors/.test(' + SAY + ')', 'The rule is off');
        await panel.run('document.querySelector("[data-step=hide] [data-key$=off]").click()');
        await panel.until('/keep_hidden\\("/.test(document.querySelector("#code").value)', 'The rule is back');
        await panel.run('const field = document.querySelector("#code"); field.value += "\\n"; field.dispatchEvent(new Event("input"))');
        await panel.until('/You changed it/.test(' + SAY + ')', 'An edit takes the old result away');
        assert.deepEqual(kit.problems, []);
    } finally {
        await kit.context.close();
    }
    console.log('ok   ' + kind + ': hidden only while it is that part, with Moss');
    await alone(kind, code);
    console.log('ok   ' + kind + ': the same without Moss');
}

/*
 * place() — a part that only its position tells apart is tried once and never saved
 */
async function place() {
    site_state.now = states('place')[0];
    const kit = await open_moss(join(temp, 'place'), true);
    try {
        kit.context.setDefaultTimeout(10000);
        await kit.page.goto(kit.home);
        await kit.page.locator('#extensions').waitFor();
        const site = await kit.context.newPage();
        await site.goto(origin + '/');
        const panel = await pick_hide(kit, site);
        await panel.until('/not saved/.test(' + SAY + ')', 'It says why');
        assert.equal(await panel.run('document.activeElement.textContent'), 'Try once', 'the keyboard is on the choice');
        await panel.run('document.querySelector("#blocks-try").click()');
        await panel.until('/Try once or Cancel/.test(' + SAY + ')', 'Nothing is saved in the meantime');
        await panel.run('document.querySelector("[data-key$=once]").click()');
        await site.locator('section[data-title=Suggestions]').waitFor({ state: 'hidden' });
        assert.ok(!/GM_addStyle|keep_hidden|nth-of-type/.test(await panel.run('document.querySelector("#code").value')), 'nothing is written down');
        await panel.run('document.querySelector("[data-key$=cancel]").click()');
        await site.locator('section[data-title=Suggestions]').waitFor({ state: 'visible' });
        assert.equal(await panel.run('document.activeElement.dataset.key'), '0 0 pick', 'Cancel goes back to the block');
        await site.reload();
        await site.waitForTimeout(SETTLED);
        assert.equal(await hidden_on(site), '');
    } finally {
        await kit.context.close();
    }
    console.log('ok   place: tried once, never saved');
}

/*
 * stop() — the popup stops one extension with the keyboard, keeps what was typed and leaves others on
 */
async function stop() {
    site_state.now = states('id')[0];
    const kit = await open_moss(join(temp, 'stop'), true);
    try {
        kit.context.setDefaultTimeout(10000);
        await kit.page.goto(kit.home);
        await kit.page.locator('#extensions .extension').first().waitFor();
        await kit.page.evaluate(async function () {
            const blocks = await import('/src/lib/page_blocks.js');
            const { scripts } = await chrome.storage.local.get('scripts');
            const head = '// ==Moss==\n// name: NAME\n// match: http://127.0.0.1/*\n// ==/Moss==\n';
            // The mark is worked out the way the picker does it, in a page with the same part.
            const { part_mark } = await import('/src/lib/sure_part.js');
            const same = document.createElement('section');
            same.id = 'suggestions';
            same.innerHTML = '<h2>Suggestions</h2>';
            document.body.append(same);
            const part = { selector: '#suggestions', name: 'Box', how: 'id', mark: part_mark('#suggestions') };
            same.remove();
            const code = blocks.put_blocks(head.replace('NAME', 'Quiet'), [{ type: 'open', steps: [{ type: 'hide', part }] }]);
            scripts.quiet = { id: 'quiet', code, enabled: true, options: {}, source: null };
            scripts.other = { id: 'other', code: head.replace('NAME', 'Other') + 'document.body.dataset.other = "on";', enabled: true, options: {}, source: null };
            await chrome.storage.local.set({ scripts });
            await chrome.runtime.sendMessage({ type: 'sync.wait' });
        });
        const site = await kit.context.newPage();
        await site.goto(origin + '/');
        await site.waitForTimeout(500);
        assert.equal(await hidden_on(site), 'Suggestions');
        await site.locator('#note').fill('Half a thought');
        const popup = await open_popup(kit, site);
        await popup.bringToFront();

        // The keyboard alone is enough: open the extension, then press its switch.
        await popup.locator('.home-page [aria-label^=Quiet]').first().focus();
        await popup.keyboard.press('Enter');
        const own = popup.locator('#inside .switch');
        await own.focus();
        const began = Date.now();
        await popup.keyboard.press('Space');
        await site.waitForFunction(function () { return getComputedStyle(document.querySelector('#suggestions')).display !== 'none'; }, null, { polling: 50 });
        console.log('     stopped after ' + (Date.now() - began) + ' ms');
        assert.equal(await site.locator('#note').inputValue(), 'Half a thought', 'the page was not loaded again');
        assert.equal(await site.evaluate(function () { return document.body.dataset.other; }), 'on', 'the other extension goes on');
        assert.equal(await site.locator('[data-moss-hidden]').count(), 0);

        // One that cannot take its change back asks first, because something was typed.
        await popup.locator('#back').click();
        await popup.locator('.home-page [aria-label^=Other]').first().click();
        await popup.locator('#inside .switch').click();
        await popup.locator('#reload-words', { hasText: 'You typed something' }).waitFor();
        assert.equal(await site.locator('#note').inputValue(), 'Half a thought');
        await popup.locator('#reload').click();
        await site.waitForFunction(function () { return document.body.dataset.other === undefined; });
        assert.equal(await hidden_on(site), '', 'it stays stopped after loading again');
        assert.deepEqual(kit.problems, []);
    } finally {
        await kit.context.close();
    }
    console.log('ok   stop: one press, and nothing typed is lost');
}

const PARTS = { id: function () { return sure('id'); }, class: function () { return sure('class'); }, place, stop };
const only = process.env.MOSS_ONLY ? process.env.MOSS_ONLY.split(',') : Object.keys(PARTS);
try {
    for (const name of only) {
        assert.ok(Object.hasOwn(PARTS, name), 'Unknown part in MOSS_ONLY: ' + name);
        await PARTS[name]();
    }
} finally {
    server.close();
    await rm(temp, { recursive: true, force: true, maxRetries: 5 });
}
