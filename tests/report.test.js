'use strict';

import test from 'node:test';
import assert from 'node:assert/strict';
import { audit_package } from '../tools/moss-audit.js';
import { build_report, diff_reports } from '../tools/moss-report.js';

test('Access reports detect promoted grants despite identical reasons', function () {
    const base = { files: [], access: new Map([['downloads', 'Save file']]) };
    const before = build_report({ ...base, manifest: { optional_permissions: ['downloads'] } });
    const after = build_report({ ...base, manifest: { permissions: ['downloads'] } });
    const changes = diff_reports(before, after);
    assert.equal(changes.permissions.removed[0].scope, 'optional');
    assert.equal(changes.permissions.added[0].scope, 'required');
});


test('Package review flags missing assets, unintended hosts and possible remote scripts', function () {
    const result = {
        manifest: { background: { service_worker: 'missing.js' }, host_permissions: ['https://other.example/*'] },
        files: [{ path: 'page.html', content: '<script src="https://example.test/library.js"></script>' }],
    };
    const findings = audit_package(result, ['https://approved.example/*']);
    assert.deepEqual(findings, [
        { code: 'MISSING_ASSET', detail: findings[0].detail },
        { code: 'REVIEW_HOST', detail: 'https://other.example/*' },
        { code: 'REMOTE_SCRIPT', detail: 'page.html' },
    ]);
});
