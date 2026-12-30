'use strict';

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { read } from './helpers.js';

const CLI = fileURLToPath(new URL('../tools/moss.js', import.meta.url));

test('check: JSON and text agree on missing header markers and modules', function () {
    const dir = mkdtempSync(join(tmpdir(), 'moss-check-'));
    const file = join(dir, 'test.moss');
    const code = read('examples/page-toast/page-toast.moss');
    const cases = [
        { text: code.replace('// ==/Moss==', ''), code: 'HEADER_UNCLOSED', line: 1 },
        { text: code.replace('moss/ui/toast', 'moss/ui/absent'), code: 'MODULE_MISSING', line: 6 },
    ];
    try {
        for (const item of cases) {
            writeFileSync(file, item.text);
            const text = spawnSync(process.execPath, [CLI, 'check', file], { encoding: 'utf8' });
            const json = spawnSync(process.execPath, [CLI, 'check', file, '--json'], { encoding: 'utf8' });
            assert.equal(text.status, 1);
            assert.equal(json.status, text.status);
            const data = JSON.parse(json.stdout);
            assert.equal(data.ok, false);
            const error = data.diagnostics[0];
            assert.equal(error.code, item.code);
            assert.equal(error.path, file);
            assert.equal(error.line, item.line);
            assert.ok(error.fix);
            assert.ok(text.stderr.includes(error.message));
        }
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
