'use strict';
/*
 * Build with AI for extensions that change a website, against a local page and a stand-in AI:
 * a broken answer is repaired once, the reviewed extension changes the page, its layout is
 * shared only when asked and without its words, and a second request changes the same code.
 *
 * See demo-kit.mjs for the environment.
 */
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { open_moss } from './demo-kit.mjs';

const PAGE = '<!doctype html><title>Bright page</title><style>body{background:#fff}</style><h1 class="headline">Secret words</h1><div id="promo">Buy</div>';
const requests = [];

/*
 * answer_for(number, prompt) -> what the stand-in AI says to each request in turn
 */
function answer_for(number, prompt) {
    if (number === 1) {
        return { summary: 'Broken', website: { name: 'Dark page', sites: ['127.0.0.1'], code: 'if (' } };
    }
    if (number === 2) {
        return { summary: 'Makes it dark.', website: { name: 'Dark page', sites: ['127.0.0.1'], early: true, css: 'body { background: rgb(1, 2, 3) !important }' } };
    }
    const code = prompt.slice(prompt.indexOf('// ==Moss=='), prompt.indexOf('\n\nPAGE LAYOUT'));
    return { summary: 'Hides the promo too.', source: code + '\nGM_addStyle("#promo { display: none !important }");\n' };
}

const server = createServer(async function (request, response) {
    let body = '';
    for await (const chunk of request) {
        body += chunk;
    }
    if (request.url === '/v1/chat/completions') {
        const messages = JSON.parse(body).messages;
        const prompt = messages[messages.length - 1].content;
        requests.push(prompt);
        response.setHeader('content-type', 'application/json');
        response.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(answer_for(requests.length, prompt)) } }] }));
    } else if (request.url === '/v1/models') {
        response.setHeader('content-type', 'application/json');
        response.end('{"data":[{"id":"test-model"}]}');
    } else {
        response.setHeader('content-type', 'text/html');
        response.end(PAGE);
    }
});
await new Promise(function (resolve) { server.listen(0, '127.0.0.1', resolve); });
const origin = 'http://127.0.0.1:' + server.address().port;
const temp = await mkdtemp(join(tmpdir(), 'moss-ai-code-'));
const { context, page, home, problems } = await open_moss(join(temp, 'profile'), true);
context.setDefaultTimeout(10000);
try {
    await page.goto(new URL('../studio/index.html', home).href);
    await page.locator('#ai-connection').click();
    await page.locator('#ai-provider').selectOption('custom');
    await page.locator('#ai-url').fill(origin + '/v1');
    await page.locator('#ai-key').fill('test-key');
    await page.locator('#ai-model').fill('test-model');
    await page.locator('#ai-save').click();
    const drafts = await page.locator('#project option').count();
    await page.goto(new URL('../studio/index.html?new=', home).href);
    await page.locator('[data-go=describe]').click();
    await page.locator('#new-request').fill('dark mode for 127.0.0.1');
    await page.locator('#new-describe button').click();
    await page.locator('#ai-review[open]').waitFor();
    assert.equal(requests.length, 2, 'the broken answer is repaired once');
    assert.match(await page.locator('#ai-review-access').innerText(), /Read and change 127\.0\.0\.1/);
    await page.locator('#ai-accept').click();
    await page.waitForURL(/script\.html\?id=/);
    assert.equal(await page.locator('#enabled').isChecked(), false, 'nothing runs before Use');
    await page.locator('#use').click();
    await page.getByText(/^It is on\./).waitFor();
    const site = await context.newPage();
    await site.goto(origin + '/');
    await site.waitForFunction(function () { return getComputedStyle(document.body).backgroundColor === 'rgb(1, 2, 3)'; });
    console.log('AI made a website extension: repair, review, use and changed page passed.');

    await page.bringToFront();
    await page.locator('#ai-request').fill('also hide the promo');
    await page.locator('#ai-layout-row').waitFor();
    assert.equal(await page.locator('#ai-layout').isChecked(), false, 'sharing the layout is a choice');
    await page.locator('#ai-layout').check();
    await page.locator('#ai-build').click();
    await page.locator('#ai-review[open]').waitFor();
    assert.match(requests[2], /PAGE LAYOUT of 127\.0\.0\.1[\s\S]*h1\.headline[\s\S]*div#promo/);
    assert.ok(!requests[2].includes('Secret words') && !requests[2].includes('Buy'), 'the words on the page stay private');
    await page.locator('#ai-accept').click();
    await page.getByText(/^Done\. Reload the website/).waitFor();
    await site.reload();
    await site.locator('#promo').waitFor({ state: 'hidden' });
    assert.equal(await site.evaluate(function () { return getComputedStyle(document.body).backgroundColor; }), 'rgb(1, 2, 3)');
    console.log('AI changed the same extension, with the layout of the page and none of its words.');

    await page.goto(new URL('../studio/index.html', home).href);
    assert.equal(await page.locator('#project option').count(), drafts + 1, 'no empty draft is left behind');
    assert.deepEqual(problems, []);
} finally {
    await context.close();
    server.close();
    await rm(temp, { recursive: true, force: true });
}
