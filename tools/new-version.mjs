'use strict';
/*
 * Gives Moss a new version in the three places that hold it.
 *
 *     node tools/new-version.mjs 0.3.0
 */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { release_version } from '../src/lib/project.js';

const ROOT = join(import.meta.dirname, '..');
const PLACES = [['manifest.json', '"version": "OLD"'], ['package.json', '"version": "OLD"'], ['src/lib/bundler.js', "MOSS_VERSION = 'OLD'"]];

const old = JSON.parse(await readFile(join(ROOT, 'manifest.json'), 'utf8')).version;
const next = process.argv[2] || '';
release_version(next, old); // throws when it is not a version or not higher
const texts = [];
for (const [file, line] of PLACES) {
    const text = await readFile(join(ROOT, file), 'utf8');
    if (text.split(line.replace('OLD', old)).length !== 2) {
        throw new Error(file + ' does not hold version ' + old + ' exactly once. Nothing was changed.');
    }
    texts.push(text.replace(line.replace('OLD', old), line.replace('OLD', next)));
}
for (let i = 0; i < PLACES.length; i++) {
    await writeFile(join(ROOT, PLACES[i][0]), texts[i]);
}
console.log('Moss ' + old + ' is now ' + next + '. Commit it and push it to main to release it.');
