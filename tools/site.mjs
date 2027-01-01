'use strict';
/*
 * Puts the website together in a new folder: node tools/site.mjs <folder>
 */
import { copyFile, cp, mkdir } from 'node:fs/promises';
import { basename, join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const SHARED = ['icons/moss.svg', 'src/fonts/Nunito-Latin.woff2', 'src/fonts/OFL.txt', 'docs/design/home.png', 'docs/design/social.png'];
// The demo makes its extension with Moss's own code.
const CODE = ['app_icon.js', 'icon_png.js', 'site-recipes.js', 'site-recipes-daily.js', 'zip.js'];

const folder = process.argv[2];
if (!folder) {
    throw new Error('Usage: node tools/site.mjs <new folder>');
}
await cp(join(ROOT, 'site'), folder, { recursive: true, errorOnExist: true, force: false });
for (const path of SHARED) {
    await copyFile(join(ROOT, path), join(folder, basename(path)));
}
await mkdir(join(folder, 'lib'));
for (const name of CODE) {
    await copyFile(join(ROOT, 'src/lib', name), join(folder, 'lib', name));
}
