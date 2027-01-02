'use strict';
/*
 * The card of a reviewed example in Discover. Moss has no reviewed example yet, so nothing shows at
 * first. Then the dashboard is given made-up records: only the one whose review still fits its code
 * shows, and a copy of it is off, credited and free to change. See demo-kit.mjs.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { open_moss, ROOT } from './demo-kit.mjs';

const temp = await mkdtemp(join(tmpdir(), 'moss-examples-'));
const code = await readFile(join(ROOT, 'examples/larger-article-text/larger-article-text.moss'), 'utf8');
const record = JSON.parse(await readFile(join(ROOT, 'examples/larger-article-text/example.json'), 'utf8'));
const sha256 = createHash('sha256').update(code).digest('hex');
const far = { ...record, review_by: '2999-01-01', review: { by: 'Test fixture', date: '2027-01-02', sha256 } };
const RECORDS = [far, { ...far, name: 'Unreviewed', review: null }, { ...far, name: 'Changed', sha256: '0'.repeat(64) }, { ...far, name: 'Late', review_by: '2020-01-01' }, { ...far, name: 'Incomplete', maintainer: '' }];

const { context, page, home, problems } = await open_moss(join(temp, 'profile'), false);
try {
    context.setDefaultTimeout(8000);
    await page.goto(home + '#discover');
    await page.locator('#collections h2').first().waitFor();
    await page.waitForTimeout(300);
    assert.equal(await page.locator('.example').count(), 0, 'nothing is called reviewed that is not');
    await page.addInitScript(function ([records, text]) {
        const real = window.fetch;
        window.fetch = function (address, options) {
            if (String(address).endsWith('/src/examples/reviewed.json')) {
                return Promise.resolve(new Response(JSON.stringify(records)));
            }
            return String(address).endsWith('.moss') ? Promise.resolve(new Response(text)) : real(address, options);
        };
    }, [RECORDS, code]);
    await page.reload();
    const card = page.locator('.example');
    await card.waitFor();
    assert.equal(await card.count(), 1, 'only the review that still counts');
    const text = await card.innerText();
    for (const part of [record.name, record.purpose, 'by Moss contributors', 'MIT', 'Reviewed by Test fixture on 2027-01-02, version 0.2.4', 'https://www.example.com/*', record.limits[0], 'To undo it']) {
        assert.ok(text.includes(part), part);
    }
    if (process.env.MOSS_SHOTS) {
        await page.screenshot({ path: join(process.env.MOSS_SHOTS, 'example-card.png') });
    }
    const before = await page.evaluate(async function () { return Object.keys((await chrome.storage.local.get('scripts')).scripts); });
    await card.getByRole('button', { name: 'Make my own copy' }).click();
    await page.waitForFunction(async function (count) { return Object.keys((await chrome.storage.local.get('scripts')).scripts).length === count + 1; }, before.length);
    const copy = await page.evaluate(async function (known) {
        const { scripts } = await chrome.storage.local.get('scripts');
        for (const id of Object.keys(scripts)) {
            if (!known.includes(id)) {
                return scripts[id];
            }
        }
        return null;
    }, before);
    assert.deepEqual([copy.enabled, copy.source, copy.code, copy.copied_from.author], [false, null, code, 'Moss contributors']);
    assert.deepEqual(problems, []);
} finally {
    await context.close();
    await rm(temp, { recursive: true, force: true, maxRetries: 5 });
}
console.log('ok   Only a review that still fits is shown, and a copy is credited and off');
