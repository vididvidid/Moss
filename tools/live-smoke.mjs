'use strict';
/*
 * The live preview in a real side panel, against a local website and a stand-in AI: a broken
 * extension is explained and fixed, a button that fails later is noticed, the website is
 * compared with and without the extension, a change is undone, and a missing part is named.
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

const PAGE = '<!doctype html><title>Shop</title><body style="font:20px sans-serif"><h1>Shop</h1><p class="cost">Secret 42</p>';
const HEAD = '// ==Moss==\n// name: Price helper\n// match: http://127.0.0.1/*\n// ==/Moss==\n';
const BROKEN = HEAD + 'document.querySelector(".price").textContent = "Cheap";\n';
// Works at first, and its button fails when pressed.
const FIXED = HEAD + 'document.querySelector(".cost").textContent = "Cheap";\nconst button = document.createElement("button");\nbutton.id = "more";\nbutton.textContent = "More";\n' +
    'button.addEventListener("click", function () { button.missing.part = 1; });\ndocument.body.append(button);\n';
const LOST = HEAD + 'GM_addStyle("#nowhere { color: red }");\n';
const prompts = [];

const server = createServer(async function (request, response) {
    let body = '';
    for await (const chunk of request) {
        body += chunk;
    }
    if (request.url === '/v1/chat/completions') {
        const messages = JSON.parse(body).messages;
        prompts.push(messages[messages.length - 1].content);
        const answer = { summary: 'It now changes the right part.', source: prompts.length === 1 ? FIXED : LOST };
        response.setHeader('content-type', 'application/json');
        response.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(answer) } }] }));
        return;
    }
    response.setHeader('content-type', 'text/html');
    response.end(PAGE);
});
await new Promise(function (resolve) { server.listen(0, '127.0.0.1', resolve); });
const origin = 'http://127.0.0.1:' + server.address().port;

const temp = await mkdtemp(join(tmpdir(), 'moss-live-'));
const { context, page, home, problems } = await open_moss(join(temp, 'profile'), true);
context.setDefaultTimeout(10000);
try {
    await page.goto(home);
    await page.locator('#extensions .extension').first().waitFor();
    await page.evaluate(async function ([code, url]) {
        const { scripts } = await chrome.storage.local.get('scripts');
        scripts.price = { id: 'price', code, enabled: false, options: {}, source: null };
        await chrome.storage.local.set({ scripts, ai: undefined });
        const providers = await import('/src/lib/ai-providers.js');
        await providers.save_connection('custom', { model: 'test-model', base_url: url + '/v1', remember: false }, 'test-key');
    }, [BROKEN, origin]);
    const site = await context.newPage();
    await site.goto(origin + '/');

    await page.bringToFront();
    await page.goto(new URL('../studio/script.html?id=price', home).href);
    await page.locator('#use').click();
    await page.locator('#open-site').click();
    const panel = await open_panel(page, /script\.html\?id=.*&tab=\d+/);
    await panel.until('document.querySelector("#live").dataset.kind === "error"', 'A broken extension is noticed');
    assert.equal(await panel.run('document.querySelector("#live-say").textContent'), 'Something went wrong. It looked for something that is not there.');
    await panel.shot('live-error');
    console.log('ok   A mistake is explained in plain words');

    await panel.run('document.querySelector("#live-fix").click()');
    await panel.until('document.querySelector("#ai-review").open', 'The AI answered');
    assert.match(prompts[0], /WHAT HAPPENED on 127\.0\.0\.1[\s\S]*- error: TypeError[\s\S]*- not found on this page: \.price/);
    assert.ok(!prompts[0].includes('Secret 42'), 'the words on the page stay private');
    await panel.run('document.querySelector("#ai-accept").click()');
    await panel.until('document.querySelector("#live").dataset.kind === "ok"', 'The fixed extension works');
    assert.equal(await site.locator('.cost').innerText(), 'Cheap', 'the website was loaded again by itself');
    await panel.shot('live-ok');
    console.log('ok   One press fixes it, and the website shows it');

    await site.locator('#more').click();
    await panel.until('document.querySelector("#live").dataset.kind === "error"', 'A button that fails later is noticed');
    console.log('ok   A mistake in a button is noticed when it is pressed');

    await panel.run('document.querySelector("#live-compare [data-on=false]").click()');
    await panel.until('document.querySelector("#live").dataset.kind === "off"', 'The website without the extension');
    assert.equal(await site.locator('.cost').innerText(), 'Secret 42');
    await panel.run('document.querySelector("#live-compare [data-on=true]").click()');
    await panel.until('document.querySelector("#live").dataset.kind === "ok"', 'The website with the extension');
    assert.equal(await site.locator('.cost').innerText(), 'Cheap');
    console.log('ok   With it and without it');

    // The person says what they see, adds to it and sends it.
    await panel.run('document.querySelector("#live-seen button:nth-child(3)").click()');
    await panel.until('/^It changes the wrong part/.test(document.querySelector("#ai-request").value)', 'The request is written down');
    assert.equal(prompts.length, 1, 'nothing is sent before Build');
    await panel.run('document.querySelector("#ai-build").click()');
    await panel.until('document.querySelector("#ai-review").open', 'The AI answered again');
    await panel.run('document.querySelector("#ai-accept").click()');
    await panel.until('document.querySelector("#live").dataset.kind === "missing"', 'A part that is not there is named');
    await panel.run('document.querySelector("#live-undo").click()');
    await panel.until('document.querySelector("#live").dataset.kind === "ok"', 'Undo brings back what worked');
    assert.equal(await site.locator('.cost').innerText(), 'Cheap');
    console.log('ok   Say what you see, a part that is missing, and undo');

    // Closing the panel during a comparison must not leave the extension off.
    await panel.run('document.querySelector("#live-compare [data-on=false]").click()');
    await panel.until('document.querySelector("#live").dataset.kind === "off"', 'Off for a comparison');
    await panel.run('setTimeout(function () { window.close(); }, 50)');
    await page.waitForFunction(async function () {
        const { scripts } = await chrome.storage.local.get('scripts');
        return scripts.price.enabled && !(await chrome.storage.session.get('live_script')).live_script;
    });
    console.log('ok   Closing the panel puts everything back');

    await page.bringToFront();
    await page.goto(new URL('../studio/index.html?starter=popup', home).href);
    await page.locator('#preview form button').first().waitFor();
    await page.evaluate(function () {
        const code = document.querySelector('#code');
        code.value = 'return input.missing.part;';
        code.dispatchEvent(new Event('change'));
    });
    await page.locator('#preview form button').first().click();
    await page.locator('#preview-fix').waitFor();
    assert.match(await page.locator('#preview-fix-text').innerText(), /not there/);
    if (process.env.MOSS_SHOTS) {
        await page.screenshot({ path: join(process.env.MOSS_SHOTS, 'live-studio.png') });
    }
    await page.locator('#preview-fix-ask').click();
    await page.waitForFunction(function () { return document.querySelector('#ai-request').value.includes('stops with this error'); });
    assert.equal(prompts.length, 2, 'the person sends it');
    console.log('ok   A tool that fails in the Studio preview leads to the AI too');
    assert.deepEqual(problems, ['Cannot set properties of undefined (setting \'part\')'], 'only the mistake made on purpose');
} finally {
    await context.close();
    server.close();
    await rm(temp, { recursive: true, force: true, maxRetries: 5 });
}
