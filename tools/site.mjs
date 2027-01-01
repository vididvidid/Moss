'use strict';
/*
 * Puts the website together in a new folder: node tools/site.mjs <folder>
 */
import { copyFile, cp } from 'node:fs/promises';
import { basename, join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const SHARED = ['icons/moss.svg', 'src/fonts/Nunito-Latin.woff2', 'src/fonts/OFL.txt', 'docs/design/demo.gif', 'docs/design/home.png', 'docs/design/social.png'];

const folder = process.argv[2];
if (!folder) {
    throw new Error('Usage: node tools/site.mjs <new folder>');
}
await cp(join(ROOT, 'site'), folder, { recursive: true, errorOnExist: true, force: false });
for (const path of SHARED) {
    await copyFile(join(ROOT, path), join(folder, basename(path)));
}
