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

test('check: project conflicts and unsupported UI entries have actionable errors', function () {
    const dir = mkdtempSync(join(tmpdir(), 'moss-project-check-'));
    const path = join(dir, 'moss.json');
    const source = join(dir, 'page.moss');
    const worker = { role: 'worker', source: 'worker.js', output: 'worker.js' };
    const ui = { role: 'ui', source: 'page.moss', output: 'page.js' };
    const manifest = { manifest_version: 3, name: 'Test', version: '1.0' };
    const cases = [
        {
            manifest: Object.assign({ background: { service_worker: 'other.js' } }, manifest),
            entries: [worker], code: 'MANIFEST_CONFLICT', input: 'other.js',
        },
        { manifest: manifest, entries: [ui], code: 'UI_EXPORT_UNSUPPORTED', input: 'page.moss' },
    ];
    try {
        writeFileSync(source, '// ==Moss==\n// name: Page\n// sandbox: page\n// ==/Moss==\n');
        for (const item of cases) {
            writeFileSync(path, JSON.stringify({ version: 1, manifest: item.manifest, entries: item.entries }));
            const result = spawnSync(process.execPath, [CLI, 'check', path, '--json'], { encoding: 'utf8' });
            assert.equal(result.status, 1);
            const diagnostic = JSON.parse(result.stdout).diagnostics[0];
            assert.equal(diagnostic.code, item.code);
            assert.ok(diagnostic.message.includes(item.input));
            assert.ok(diagnostic.fix);
        }
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test('pack: reject remote executable and unresolved imports while allowing JSON fetch', function () {
    const dir = mkdtempSync(join(tmpdir(), 'moss-remote-'));
    const path = join(dir, 'moss.json');
    const popup = join(dir, 'popup.html');
    const output = join(dir, 'build.zip');
    const descriptor = {
        version: 1,
        manifest: { manifest_version: 3, name: 'Test', version: '1.0' },
        entries: [{ role: 'popup', source: 'popup.html', output: 'popup.html' },
            { role: 'asset', source: 'main.js', output: 'main.js' }],
    };
    try {
        writeFileSync(path, JSON.stringify(descriptor));
        writeFileSync(popup, '<script src="https://example.invalid/remote.js"></script>');
        writeFileSync(join(dir, 'main.js'), 'fetch("https://example.invalid/data.json");');
        let result = spawnSync(process.execPath, [CLI, 'pack', path, '--out', output], { encoding: 'utf8' });
        assert.equal(result.status, 1);
        assert.match(result.stderr, /remote executable input/);
        writeFileSync(popup, '<script type="module" src="main.js"></script>');
        writeFileSync(join(dir, 'main.js'), 'import "./missing.js";');
        result = spawnSync(process.execPath, [CLI, 'pack', path, '--out', output], { encoding: 'utf8' });
        assert.equal(result.status, 1);
        assert.match(result.stderr, /missing\.js/);
        writeFileSync(join(dir, 'main.js'), 'fetch("https://example.invalid/data.json");');
        result = spawnSync(process.execPath, [CLI, 'pack', path, '--out', output], { encoding: 'utf8' });
        assert.equal(result.status, 0, result.stderr);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
