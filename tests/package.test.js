'use strict';
/*
 * The package people download (tools/moss.js store) holds every file Moss loads.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, posix } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { moss_files, without_debugger } from '../tools/no-debugger.mjs';

const ROOT = join(import.meta.dirname, '..');

/*
 * names_in(zip) -> the file names in a zip, from its central directory
 */
function names_in(zip) {
    const names = new Set();
    let at = zip.indexOf(Buffer.from([0x50, 0x4b, 1, 2]));
    while (at !== -1 && zip.readUInt32LE(at) === 0x02014b50) {
        const length = zip.readUInt16LE(at + 28);
        names.add(zip.toString('utf8', at + 46, at + 46 + length));
        at += 46 + length + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
    }
    return names;
}

/*
 * first_file(zip) -> the JSON of the first file in a zip, which is manifest.json
 */
function first_file(zip) {
    const entry = zip.indexOf(Buffer.from([0x50, 0x4b, 1, 2]));
    const start = 30 + zip.readUInt16LE(26) + zip.readUInt16LE(28);
    const bytes = zip.subarray(start, start + zip.readUInt32LE(entry + 20));
    return JSON.parse(zip.readUInt16LE(entry + 10) === 0 ? bytes : inflateRawSync(bytes));
}

test('the package holds every file Moss loads', function () {
    const folder = mkdtempSync(join(tmpdir(), 'moss-package-'));
    try {
        const file = join(folder, 'moss.zip');
        execFileSync(process.execPath, [join(ROOT, 'tools/moss.js'), 'store', '--out', file]);
        const names = names_in(readFileSync(file));
        assert.ok(names.has('manifest.json') && names.size > 100, 'files: ' + names.size);
        const missing = [];
        for (const name of names) {
            if (!name.endsWith('.js') && !name.endsWith('.html')) {
                continue;
            }
            const text = readFileSync(join(ROOT, name), 'utf8');
            const needed = [];
            for (const match of name.endsWith('.js') ? text.matchAll(/^(?:import|export|\}) ?[^'\n]*'(\.[^']+)';/gm) : []) {
                needed.push(posix.join(posix.dirname(name), match[1]));
            }
            // A name without a folder belongs to code that Moss writes into exports.
            for (const match of text.matchAll(/getURL\('([\w.-]+\/[\w./-]+\.\w+)/g)) {
                needed.push(match[1]);
            }
            for (const match of name.endsWith('.html') ? text.matchAll(/<(?:script|link)[^>]+(?:src|href)="([\w./-]+)"/g) : []) {
                needed.push(posix.join(posix.dirname(name), match[1]));
            }
            for (const path of needed) {
                if (!names.has(path)) {
                    missing.push(name + ' needs ' + path);
                }
            }
        }
        assert.deepEqual(missing, []);
    } finally {
        rmSync(folder, { recursive: true, force: true });
    }
});

test('a package with a key keeps its identity, and the store package has none', function () {
    const folder = mkdtempSync(join(tmpdir(), 'moss-key-'));
    try {
        const pem = join(folder, 'key.txt');
        writeFileSync(pem, '-----BEGIN PUBLIC KEY-----\nQUJD\nREVG\n-----END PUBLIC KEY-----\n');
        for (const [name, extra, key] of [['store', [], undefined], ['install', ['--key', pem], 'QUJDREVG']]) {
            const file = join(folder, name + '.zip');
            execFileSync(process.execPath, [join(ROOT, 'tools/moss.js'), 'store', '--out', file, ...extra]);
            assert.equal(first_file(readFileSync(file)).key, key, name);
        }
    } finally {
        rmSync(folder, { recursive: true, force: true });
    }
});

test('the test copy without the debugger differs in that one permission', async function () {
    const before = readFileSync(join(ROOT, 'manifest.json'), 'utf8');
    const files = await moss_files();
    const less = new Map(without_debugger(files));
    assert.equal(less.size, files.length);
    for (const [path, content] of files) {
        if (path !== 'manifest.json') {
            assert.ok(Buffer.from(less.get(path)).equals(Buffer.from(content)), path);
            continue;
        }
        const wanted = JSON.parse(content);
        wanted.permissions.splice(wanted.permissions.indexOf('debugger'), 1);
        assert.deepEqual(JSON.parse(less.get(path)), wanted);
    }
    assert.equal(readFileSync(join(ROOT, 'manifest.json'), 'utf8'), before, 'Moss itself is not changed');
    assert.ok(!less.has('tools/no-debugger.mjs') && less.has('src/lib/example_record.js'));
});
