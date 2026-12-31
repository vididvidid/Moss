'use strict';

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inspect_studio } from '../tools/moss-inspect.js';

test('Offline inspection never runs authored actions', function () {
    const data = JSON.parse(readFileSync(new URL('./fixtures/studio-collection.json', import.meta.url)));
    for (const spec of Object.values(data.fixtures)) {
        const result = inspect_studio({ ...spec, code: 'throw new Error("Must stay inert");' });
        assert.ok(result.files.includes('manifest.json'));
    }
    assert.throws(function () {
        inspect_studio({ ...data.fixtures.counter, places: ['unsupported'] });
    });
});

test('Offline fixture inventory covers a page rule, unsupported target and legacy collector', function () {
    const data = JSON.parse(readFileSync(new URL('./fixtures/studio-collection.json', import.meta.url)));
    const rule = { ...data.fixtures.counter, places: ['page'], scope: 'https://study.example/*' };
    const report = inspect_studio(rule);
    assert.ok(report.files.includes('page.js'));
    assert.equal(report.hosts[0].name, rule.scope);
    assert.equal(inspect_studio(data.fixtures.legacy).permissions.length, 5);
    assert.throws(function () { inspect_studio({ ...rule, scope: 'file:///example' }); }, /scope/);
});
