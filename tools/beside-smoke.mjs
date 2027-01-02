'use strict';
/*
 * Making an extension next to its website: New opens in the side panel of that website, a
 * ready-made choice and an AI answer both show on it at once, fixes that keep failing lead back
 * to what worked, and earlier versions and safety copies bring things back.
 *
 * See demo-kit.mjs for the environment. MOSS_SHOTS: optional folder for pictures of the panel.
 */
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { open_moss } from './demo-kit.mjs';
import { open_panel } from './panel-kit.mjs';

const PAGE = '<!doctype html><title>Shop</title><body style="font:20px sans-serif;background:#fff"><h1>Shop</h1><p class="cost">42</p>';
const LIVE = 'document.querySelector("#live") && document.querySelector("#live").dataset.kind';
let prompts = 0;

const server = createServer(async function (request, response) {
    for await (const chunk of request) {
        void chunk;
    }
    if (request.url === '/v1/chat/completions') {
        prompts++;
        // The first answer works. Every later one breaks it.
        const answer = prompts === 1 ?
            { summary: 'Red price', website: { name: 'Red price', description: 'Shows the price in red', sites: ['127.0.0.1'], css: '.cost { color: rgb(200, 0, 0) }' } } :
            { summary: 'Another try', source: '// ==Moss==\n// name: Red price\n// match: http://127.0.0.1/*\n// ==/Moss==\ndocument.querySelector(".lost' + prompts + '").remove();\n' };
        response.setHeader('content-type', 'application/json');
        response.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(answer) } }] }));
        return;
    }
    response.setHeader('content-type', 'text/html');
    response.end(PAGE);
});
await new Promise(function (resolve) { server.listen(0, '127.0.0.1', resolve); });
const origin = 'http://127.0.0.1:' + server.address().port;

const temp = await mkdtemp(join(tmpdir(), 'moss-beside-'));
const { context, page, home } = await open_moss(join(temp, 'profile'), true);
context.setDefaultTimeout(10000);

/*
 * new_beside(site) -> the side panel, opened the way the popup's New extension button does it
 */
async function new_beside(site) {
    const popup = await context.newPage();
    // The popup opens over the website; here it has a tab of its own, so it is told which one to use.
    await popup.addInitScript(function (address) {
        const query = chrome.tabs.query.bind(chrome.tabs);
        chrome.tabs.query = function (wanted) { return query(wanted.active ? { url: address + '/*' } : wanted); };
    }, origin.replace(/:\d+$/, ''));
    await popup.goto(new URL('../popup/list.html', home).href);
    await popup.locator('#new-here').click();
    await site.bringToFront();
    const panel = await open_panel(page, /index\.html\?new=.*&tab=\d+/);
    await panel.until('document.querySelector("#new-extension[open] [data-recipe]") !== null', 'The choices for this website show');
    return panel;
}

try {
    await page.goto(home);
    await page.locator('#extensions').waitFor();
    await page.evaluate(async function (url) {
        const providers = await import('/src/lib/ai-providers.js');
        await providers.save_connection('custom', { model: 'test-model', base_url: url + '/v1', remember: false }, 'test-key');
    }, origin);
    const site = await context.newPage();
    await site.goto(origin + '/');

    // A ready-made choice: one press, and the website next to the panel changes.
    let panel = await new_beside(site);
    assert.match(await panel.run('document.querySelector("#new-title").textContent'), /^Change 127\.0\.0\.1/);
    assert.equal(await panel.run('document.querySelector("#new-where").offsetParent'), null, 'the website is known, so it is not asked');
    assert.equal(await panel.run('document.querySelector("header").offsetParent'), null, 'only what is needed shows');
    await panel.shot('beside-new');
    await panel.run('document.querySelector("[data-recipe=dark_site]").click()');
    await panel.until(LIVE + ' === "ok"', 'The ready-made one is on and works');
    await panel.shot('beside-made');
    const background = await site.evaluate(function () { return getComputedStyle(document.documentElement).filter + getComputedStyle(document.body).backgroundColor; });
    assert.notEqual(background, 'nonergb(255, 255, 255)', 'the website changed');
    console.log('ok   New opens next to the website, and a choice shows on it at once');

    // The bar at the bottom: all of Moss, without leaving the panel.
    for (const [place, shows] of [['library', '.extension'], ['discover', '#market-form'], ['settings', '#view-settings .list-row'], ['guide', '#view-guide .list-row']]) {
        await panel.run('setTimeout(function () { document.querySelector("#panel-bar [data-place=' + place + ']").click(); }, 0)');
        await panel.until('document.querySelector("#panel-bar [data-place=' + place + '][aria-current]") !== null && document.querySelector(' + JSON.stringify(shows) + ') !== null && document.querySelector(' + JSON.stringify(shows) + ').offsetParent !== null', place + ' shows in the panel');
        assert.equal(await panel.run('document.documentElement.scrollWidth <= innerWidth'), true, place + ' fits the panel');
        await site.waitForTimeout(500);
        await panel.shot('panel-' + place);
    }
    await panel.run('setTimeout(function () { document.querySelector("#panel-bar [data-place=site]").click(); }, 0)');
    await panel.until(LIVE + ' === "ok"', 'This site goes back to the extension');
    await panel.run('setTimeout(function () { document.querySelector("#panel-bar [data-place=library]").click(); }, 0)');
    await panel.until('document.querySelector(".extension .row-open, .app-open, [data-key]") !== null', 'The extensions show again');
    await panel.run('setTimeout(function () { document.querySelector("#new").click(); }, 0)');
    await panel.until('document.querySelector("#new-extension[open]") !== null && /^Change 127/.test(document.querySelector("#new-title").textContent)', 'New extension is for this website');
    console.log('ok   The bar goes to all of Moss inside the panel');

    // Opened from Extensions: one for another website that is also off, then a tool with a window of its own.
    const elsewhere = '// ==Moss==\n// name: Elsewhere\n// match: ' + origin.replace('127.0.0.1', 'localhost') + '/*\n// ==/Moss==\ndocument.body.style.color = "rgb(1, 2, 3)";';
    await panel.run('import("/src/lib/store.js").then(function (store) { return store.put_script({ id: "elsewhere", enabled: false, created_at: 1, code: ' + JSON.stringify(elsewhere) + ' }); }).then(function () { return 1; })');
    await panel.run('setTimeout(function () { document.querySelector("#panel-bar [data-place=library]").click(); }, 0)');
    await panel.until('document.querySelector("#layout-list") !== null && document.querySelector("#extensions").childElementCount > 0', 'The extensions show');
    await panel.run('document.querySelector("#layout-list").click()');
    await panel.until('document.querySelector("a.row-open[href*=elsewhere]") !== null', 'The other extension is in the list');
    await panel.run('setTimeout(function () { document.querySelector("a.row-open[href*=elsewhere]").click(); }, 0)');
    await panel.until('/another website/.test((document.querySelector("#live-say") || {}).textContent)', 'It says that it is for another website');
    await panel.shot('panel-elsewhere');
    await panel.run('document.querySelector("#live-go").click()');
    await panel.until('/switched off/.test(document.querySelector("#live-say").textContent)', 'There it says that it is off');
    await panel.run('document.querySelector("#live-go").click()');
    await panel.until(LIVE + ' === "ok"', 'Switched on, it works');
    assert.match(site.url(), /localhost/, 'the tab went to its website');
    await site.goto(origin);
    await panel.run('setTimeout(function () { location.href = "../studio/index.html?starter=popup"; }, 0)');
    await panel.until('document.querySelector("#panel-bar [data-place=library][aria-current]") !== null && document.querySelector("#components") !== null', 'Studio itself works in the panel');
    assert.equal(await panel.run('document.documentElement.scrollWidth <= innerWidth'), true, 'Studio fits the panel');
    await site.waitForTimeout(800);
    await panel.shot('panel-studio');
    console.log('ok   Every kind of extension opens inside the panel');
    await panel.run('setTimeout(function () { window.close(); }, 50)');
    await page.waitForTimeout(500);

    // The empty panel, as Chrome's own side panel menu opens it.
    await page.bringToFront();
    await page.evaluate(function () {
        const button = document.createElement('button');
        button.id = 'test-open';
        button.addEventListener('click', async function () {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            void chrome.sidePanel.open({ windowId: tab.windowId });
        });
        button.style.cssText = 'position:fixed;inset:0;z-index:99';
        document.body.append(button);
    });
    await page.locator('#test-open').click();
    const empty = await open_panel(page, /sidepanel\.html/);
    await empty.until('document.querySelector("#open-moss") !== null', 'The empty panel offers Moss');
    await page.evaluate(function () { document.querySelector('#test-open').remove(); });
    await site.bringToFront();
    await site.waitForTimeout(500);
    await empty.run('document.querySelector("#open-moss").click()');
    panel = await open_panel(page, /dashboard\/index\.html\?tab=/);
    await panel.until('document.querySelector("#panel-bar") !== null', 'All of Moss opens there');
    console.log('ok   The empty panel opens all of Moss');
    await panel.run('setTimeout(function () { window.close(); }, 50)');
    await page.waitForTimeout(500);

    // Developers can start with code right away.
    panel = await new_beside(site);
    await panel.run('setTimeout(function () { document.querySelector("#new-code").click(); }, 0)');
    await panel.until('document.querySelector("#tabs [data-tab=code].active") !== null && document.body.classList.contains("beside")', 'The code editor opens next to the website');
    assert.match(await panel.run('document.querySelector("#code").value'), /match: +http:\/\/127/);
    console.log('ok   Write code opens next to the website');
    await panel.run('setTimeout(function () { window.close(); }, 50)');
    await page.waitForTimeout(500);

    // Blocks: point at a part of the website, and no AI or code is needed.
    panel = await new_beside(site);
    await panel.run('setTimeout(function () { document.querySelector("#new-blocks").click(); }, 0)');
    await panel.until('document.querySelector("#blocks-work") !== null && document.querySelector("#blocks-work").offsetParent !== null', 'The blocks show');
    await panel.run('document.querySelector("[data-add=hide]").click()');
    await panel.run('document.querySelector("#blocks-try").click()');
    await panel.until('/Pick a part/.test(document.querySelector("#blocks-say").textContent)', 'What is missing is said');
    await panel.run('document.querySelector("[data-step=hide] .btn").click()');
    await panel.until('/Now press/.test(document.querySelector("#blocks-say").textContent)', 'The website can be pointed at');
    await site.waitForTimeout(300);
    await site.locator('h1').click({ force: true });
    await panel.until('document.querySelector("[data-step=hide] .btn").textContent === "Heading"', 'The part is chosen');
    await panel.run('document.querySelector("#blocks-try").click()');
    await site.locator('h1').waitFor({ state: 'hidden' });
    await panel.until('/What you picked is hidden/.test(document.querySelector("#blocks-say").textContent)', 'The blocks work');
    assert.match(await panel.run('document.querySelector("#code").value'), /GM_addStyle/, 'blocks are ordinary code');
    console.log('ok   Blocks change the website without AI or code');
    await panel.run('setTimeout(function () { window.close(); }, 50)');
    await page.waitForTimeout(500);

    // In words, with an AI.
    panel = await new_beside(site);
    await panel.run('window.found = []; window.addEventListener("error", function (event) { window.found.push(event.message); })');
    await panel.run('document.querySelector(".new-card.is-other").click()');
    await panel.run('document.querySelector("#new-request").value = "Show the price in red"');
    await panel.run('document.querySelector("#new-describe button").click()');
    await panel.until('document.querySelector("#ai-review").open', 'The AI answered');
    await panel.until('document.querySelector("#ai-review .look-view") !== null && document.querySelector("#ai-review .look-view").clientHeight > 50', 'The website shows in the answer');
    await site.waitForTimeout(600);
    await panel.shot('beside-review');
    // The panel made narrower and wider again, as by dragging its edge.
    for (const width of ['280px', '310px', '']) {
        await panel.run('document.querySelector("#ai-review").style.width = "' + width + '"');
        await site.waitForTimeout(250);
        const [wide, tall] = await panel.run('(function (view) { return [view.offsetWidth, view.offsetHeight]; })(document.querySelector("#ai-review .look-view"))');
        assert.ok(Math.abs(tall - wide * 10 / 16) < 3, 'the picture keeps its shape: ' + wide + ' by ' + tall);
    }
    assert.deepEqual(await panel.run('window.found'), [], 'Chrome has nothing to list under Errors');
    await panel.run('document.querySelector("#ai-accept").click()');
    await panel.until(LIVE + ' === "ok"', 'What the AI made is on and works');
    assert.equal(await site.evaluate(function () { return getComputedStyle(document.querySelector('.cost')).color; }), 'rgb(200, 0, 0)');
    console.log('ok   Described in words, it shows on the website too');

    // Developers write the code themselves: Save shows it on the website.
    await panel.run('document.querySelector("#tabs [data-tab=code]").click()');
    await panel.shot('beside-code');
    await panel.run('const field = document.querySelector("#code"); field.value = field.value.replace("200, 0, 0", "0, 0, 200"); field.dispatchEvent(new Event("input")); document.querySelector("#save").click()');
    await site.waitForFunction(function () { return getComputedStyle(document.querySelector('.cost')).color === 'rgb(0, 0, 200)'; });
    await panel.run('document.querySelector("#tabs [data-tab=basics]").click()');
    await panel.until(LIVE + ' === "ok"', 'The new code works');
    console.log('ok   Code written by hand shows on the website when saved');

    // A change breaks it, and two fixes do not help.
    await panel.run('document.querySelector("#ai-request").value = "Make it blink"');
    await panel.run('document.querySelector("#ai-build").click()');
    for (let i = 0; i < 3; i++) {
        await panel.until('document.querySelector("#ai-review").open', 'The AI answered a change');
        await panel.run('document.querySelector("#ai-accept").click()');
        await panel.until(LIVE + ' === "busy"', 'The website loads again');
        await panel.until('["error", "stop"].includes(' + LIVE + ')', 'The mistake is explained');
        if (i < 2) {
            assert.ok(await panel.run('document.querySelector("#live-go").hidden'), 'no way out is pushed before two fixes');
            await panel.run('document.querySelector("#live-fix").click()');
        }
    }
    assert.match(await panel.run('document.querySelector("#live-say").textContent'), /2 fixes did not help/);
    await panel.shot('beside-stuck');
    await panel.run('document.querySelector("#live-go").click()');
    await panel.until(LIVE + ' === "ok"', 'The version that worked is back');
    assert.equal(await site.evaluate(function () { return getComputedStyle(document.querySelector('.cost')).color; }), 'rgb(0, 0, 200)');
    console.log('ok   After two fixes that fail, one press goes back to what worked');

    // Earlier versions stay, also after the browser is closed.
    await page.bringToFront();
    const id = await page.evaluate(async function () {
        const { scripts } = await chrome.storage.local.get('scripts');
        for (const script of Object.values(scripts)) {
            if (script.code.includes('Red price')) {
                return script.id;
            }
        }
        return '';
    });
    await page.goto(new URL('../studio/script.html?id=' + id, home).href);
    await page.locator('#editor-menu summary').click();
    await page.locator('#earlier').click();
    await page.locator('.earlier-row').first().waitFor();
    assert.equal(await page.locator('.earlier-row').count(), 5);
    if (process.env.MOSS_SHOTS) {
        await page.screenshot({ path: join(process.env.MOSS_SHOTS, 'beside-earlier.png') });
    }
    await page.locator('.earlier-row button').first().click();
    await page.waitForFunction(function () { return document.querySelector('#code').value.includes('.lost4'); });
    await page.waitForFunction(function () { return !document.querySelector('#earlier-dialog').open; });
    console.log('ok   Earlier versions come back from the menu');

    // What is open now has a mistake. The last one that ran without errors is at the top, and
    // bringing it back changes this extension only.
    const others = function () {
        return page.evaluate(async function (own) {
            const { scripts } = await chrome.storage.local.get('scripts');
            delete scripts[own];
            return JSON.stringify(scripts);
        }, id);
    };
    const before = await others();
    await page.reload();
    await page.locator('#editor-menu summary').click();
    await page.locator('#earlier').click();
    await page.locator('.earlier-row').first().waitFor();
    assert.equal(await page.locator('.earlier-row').first().getAttribute('id'), 'last-worked');
    await page.locator('#last-worked button').click();
    await page.waitForFunction(async function (key) {
        const { code } = (await chrome.storage.local.get('scripts')).scripts[key];
        return code.includes('0, 0, 200') && !code.includes('.lost');
    }, id);
    assert.equal(await others(), before, 'nothing else changed');
    console.log('ok   The last version that ran without errors comes back after a reload');

    // Everything is gone at once: Home offers the safety copy.
    await page.evaluate(async function () {
        const { keep_copy } = await import('/src/lib/safety_copy.js');
        await keep_copy(Date.now());
        await chrome.storage.local.remove(['scripts', 'trash', 'studio_apps']);
    });
    await page.goto(home);
    await page.locator('#lost').waitFor();
    if (process.env.MOSS_SHOTS) {
        await page.screenshot({ path: join(process.env.MOSS_SHOTS, 'beside-lost.png') });
    }
    await page.locator('#lost-back').click();
    await page.waitForFunction(async function (key) { return Boolean(((await chrome.storage.local.get('scripts')).scripts || {})[key]); }, id);
    await page.locator('#extensions .extension').first().waitFor();
    console.log('ok   Lost extensions come back from the safety copy');
} finally {
    await context.close();
    server.close();
    await rm(temp, { recursive: true, force: true, maxRetries: 5 });
}
