'use strict';
/*
 * Safety copies and earlier versions: what is kept, what is thrown away and what comes back.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { missing_from, old_days, parts_of } from '../src/lib/safety_copy.js';
import { load_versions, put_script, remove_script } from '../src/lib/store.js';

/*
 * use_storage(start) -> the object that stands in for chrome.storage.local
 */
function use_storage(start) {
    const kept = structuredClone(start);
    globalThis.chrome = { storage: { local: {
        get: async function (key) { return { [key]: structuredClone(kept[key]) }; },
        set: async function (patch) { Object.assign(kept, structuredClone(patch)); },
        remove: async function (keys) {
            for (const key of [].concat(keys)) {
                delete kept[key];
            }
        },
    } } };
    return kept;
}

test('a copy holds the extensions and their data, never keys or downloads', function () {
    const data = parts_of({ scripts: { a: {} }, 'values:a': { n: 1 }, settings: {}, tokens: { a: 'secret' }, ai: { key: 'secret' }, require_cache: {} });
    assert.deepEqual(Object.keys(data).sort(), ['scripts', 'settings', 'values:a']);
});

test('the newest copies stay, and the fullest one always does', function () {
    const copies = [];
    for (let i = 1; i <= 7; i++) {
        copies.push({ day: 'day' + i, saved: i, count: i === 1 ? 20 : 2 });
    }
    assert.deepEqual(old_days(copies), ['day2']);
    assert.deepEqual(old_days(copies.slice(0, 3)), []);
});

test('only what is missing comes back', function () {
    const copy = { scripts: { a: { code: 'old' }, b: { code: 'b' } }, settings: { x: 1 }, 'values:a': { n: 1 }, 'values:b': { n: 2 } };
    const { patch, count } = missing_from(copy, { scripts: { a: { code: 'new' } }, settings: { x: 2 }, 'values:a': { n: 9 } });
    assert.equal(count, 1);
    assert.deepEqual(patch, { scripts: { a: { code: 'new' }, b: { code: 'b' } }, 'values:b': { n: 2 } });
});

test('changing the code keeps the earlier version, and deleting removes them', async function () {
    const kept = use_storage({ scripts: {} });
    await put_script({ id: 'a', code: 'one' });
    assert.deepEqual(await load_versions('a'), []);
    await put_script({ id: 'a', code: 'two' });
    await put_script({ id: 'a', code: 'two', enabled: true });
    const versions = await load_versions('a');
    assert.equal(versions.length, 1);
    assert.equal(versions[0].code, 'one');
    for (let i = 0; i < 30; i++) {
        await put_script({ id: 'a', code: 'number ' + i });
    }
    assert.equal((await load_versions('a')).length, 20);
    assert.equal((await load_versions('a'))[0].code, 'number 28');
    await remove_script('a');
    assert.equal(kept['versions:a'], undefined);
});
