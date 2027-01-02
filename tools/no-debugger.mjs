'use strict';
/*
 * A test copy of Moss without the debugger permission, to compare what Chrome asks and what still
 * works. It is never published, and manifest.json of Moss itself stays as it is.
 *
 *     node tools/no-debugger.mjs <new folder>
 */
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { read_zip } from './read_zip.mjs';

/*
 * moss_files() -> [[path, content]] of the package that people get
 */
export async function moss_files() {
    const temp = await mkdtemp(join(tmpdir(), 'moss-files-'));
    try {
        const file = join(temp, 'moss.zip');
        execFileSync(process.execPath, [join(import.meta.dirname, 'moss.js'), 'store', '--out', file]);
        return read_zip(await readFile(file));
    } finally {
        await rm(temp, { recursive: true, force: true });
    }
}

/*
 * without_debugger(files) -> the same files, with that one permission gone from manifest.json
 */
export function without_debugger(files) {
    const out = [];
    for (const [path, content] of files) {
        if (path !== 'manifest.json') {
            out.push([path, content]);
            continue;
        }
        const manifest = JSON.parse(content);
        const at = manifest.permissions.indexOf('debugger');
        if (at < 0) {
            throw new Error('Moss does not ask for the debugger permission.');
        }
        manifest.permissions.splice(at, 1);
        out.push([path, JSON.stringify(manifest, null, 2) + '\n']);
    }
    return out;
}

/*
 * write_files(files, folder) — put them in that folder
 */
export async function write_files(files, folder) {
    for (const [path, content] of files) {
        await mkdir(dirname(join(folder, path)), { recursive: true });
        await writeFile(join(folder, path), content);
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    if (process.argv.length !== 3) {
        throw new Error('Usage: node tools/no-debugger.mjs <new folder>');
    }
    const folder = resolve(process.argv[2]);
    await mkdir(folder); // stops when it is already there
    await write_files(without_debugger(await moss_files()), folder);
    console.log(folder + ': a test copy without the debugger permission. Do not publish it.');
}
