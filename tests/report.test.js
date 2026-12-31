'use strict';

import test from 'node:test';
import assert from 'node:assert/strict';
import { build_report, diff_reports } from '../tools/moss-report.js';

test('Access reports detect promoted grants despite identical reasons', function () {
    const base = { files: [], access: new Map([['downloads', 'Save file']]) };
    const before = build_report({ ...base, manifest: { optional_permissions: ['downloads'] } });
    const after = build_report({ ...base, manifest: { permissions: ['downloads'] } });
    const changes = diff_reports(before, after);
    assert.equal(changes.permissions.removed[0].scope, 'optional');
    assert.equal(changes.permissions.added[0].scope, 'required');
});
