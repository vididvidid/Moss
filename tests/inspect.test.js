'use strict';

import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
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


test('CLI and Studio agree on the same project reports', function () {
    const data = JSON.parse(readFileSync(new URL('./fixtures/studio-collection.json', import.meta.url)));
    const directory = mkdtempSync(join(tmpdir(), 'moss-inspect-'));
    const input = join(directory, 'studio.json');
    try {
        for (const spec of [...Object.values(data.fixtures), { ...data.fixtures.counter, places: ['page'] }]) {
            writeFileSync(input, '\uFEFF' + JSON.stringify(spec));
            const report = execFileSync(process.execPath, ['tools/moss.js', 'report', input], { encoding: 'utf8' });
            assert.deepEqual(JSON.parse(report), inspect_studio(spec));
            const offline = execFileSync(process.execPath, ['tools/moss-inspect.js', input], { encoding: 'utf8' });
            assert.deepEqual(JSON.parse(offline), inspect_studio(spec));
        }
    } finally {
        rmSync(directory, { recursive: true, force: true });
    }
});
