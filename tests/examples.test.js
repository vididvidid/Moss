'use strict';
/*
 * Examples with a record: nothing is listed without every fact, a review counts only for the exact
 * code, and a copy keeps the credit. Also what changes in access between two releases.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { check_record, copy_of, review_state } from '../src/lib/example_record.js';
import { build_report } from '../tools/moss-report.js';
import { review_package } from '../tools/moss-review.js';

const ROOT = join(import.meta.dirname, '..');
const NAMES = ['page-toast', 'larger-article-text', 'selection-collector'];

/*
 * load(name) -> { record, code } of an example in examples/
 */
function load(name) {
    const record = JSON.parse(readFileSync(join(ROOT, 'examples', name, 'example.json'), 'utf8'));
    return { record, code: readFileSync(join(ROOT, 'examples', name, record.code), 'utf8') };
}

test('the three records are complete, fit their code, and claim no review', async function () {
    for (const name of NAMES) {
        const { record, code } = load(name);
        assert.deepEqual(check_record(record), record, name);
        assert.equal(record.sha256, createHash('sha256').update(code).digest('hex'), name);
        assert.equal(record.review, null, name + ': nobody has reviewed it');
        assert.equal((await review_state(record, code, '2027-01-02')).reviewed, false);
    }
    assert.deepEqual(JSON.parse(readFileSync(join(ROOT, 'src/examples/reviewed.json'), 'utf8')), [], 'so none is listed in Moss');
});

test('a record with something missing, unknown or too wide is refused', function () {
    const { record } = load('larger-article-text');
    for (const key of Object.keys(record)) {
        if (key !== 'review') {
            const less = { ...record };
            delete less[key];
            assert.throws(function () { check_record(less); }, undefined, key);
        }
    }
    for (const change of [{ scope: ['<all_urls>'] }, { scope: ['https://*/*'] }, { scope: ['*://example.com/*'] }, { purpose: ' ' }, { sha256: 'abc' }, { review_by: 'soon' }, { review: undefined }, { review: { by: 'A' } }, { price: 5 }]) {
        assert.throws(function () { check_record({ ...record, ...change }); }, undefined, JSON.stringify(change));
    }
});

test('a review ends when the code, the websites or the date change', async function () {
    const { record, code } = load('larger-article-text');
    const reviewed = check_record({ ...record, review: { by: 'Test fixture', date: '2027-01-02', sha256: record.sha256 } });
    assert.equal((await review_state(reviewed, code, '2027-01-03')).reviewed, true);
    assert.match((await review_state(reviewed, code + '\n', '2027-01-03')).text, /code changed/);
    assert.match((await review_state({ ...reviewed, scope: ['https://other.example/*'] }, code, '2027-01-03')).text, /other websites/);
    assert.match((await review_state(reviewed, code, '2027-04-02')).text, /out of date/);
    const wider = code.replace('https://www.example.com/*', '*://*/*');
    const hash = createHash('sha256').update(wider).digest('hex');
    assert.equal((await review_state({ ...reviewed, sha256: hash, review: { ...reviewed.review, sha256: hash } }, wider, '2027-01-03')).reviewed, false, 'a wider update needs its own review');
});

test('a copy is off, is not updated, and keeps the credit without an address', function () {
    const { record, code } = load('page-toast');
    const before = structuredClone(record);
    const copy = copy_of(record, code, 'mine');
    assert.deepEqual([copy.enabled, copy.source, copy.code], [false, null, code]);
    assert.deepEqual(copy.copied_from, { name: record.name, author: record.author, license: record.license, release: record.release });
    assert.ok(!/https?:/.test(JSON.stringify(copy.copied_from)));
    copy.code += 'x';
    copy.copied_from.name = 'Other';
    assert.deepEqual(record, before, 'the source stays as it was');
});

test('an update that wants more needs a decision of its own', async function () {
    const folder = mkdtempSync(join(tmpdir(), 'moss-update-'));
    try {
        /*
         * result_of(extra) -> a small build with that in its manifest
         */
        const result_of = function (extra) {
            return { files: [{ path: 'manifest.json', content: '{}' }], access: new Map(), manifest: { name: 'A', version: '1.0', permissions: ['storage'], ...extra } };
        };
        const before = build_report(result_of({}));
        const cases = [
            ['same', {}, [], /^No new access/], ['less', { permissions: [] }, [], /^No new access/],
            ['more', { permissions: ['storage', 'tabs'], host_permissions: ['https://a.example/*'] }, ['tabs (required)', 'https://a.example/* (required)'], /^Open/],
        ];
        for (const [name, extra, added, decision] of cases) {
            await review_package(result_of(extra), join(folder, name), before);
            const review = JSON.parse(readFileSync(join(folder, name, 'review.json'), 'utf8'));
            assert.deepEqual(review.new_access, added, name);
            assert.match(review.decision, decision, name);
        }
        await review_package(result_of({}), join(folder, 'first'));
        assert.match(JSON.parse(readFileSync(join(folder, 'first', 'review.json'), 'utf8')).decision, /^Open/, 'a first review is open too');
    } finally {
        rmSync(folder, { recursive: true, force: true });
    }
});
