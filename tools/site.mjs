'use strict';
/*
 * Puts the website together in a new folder: node tools/site.mjs <folder>
 */
import { createHash } from 'node:crypto';
import { copyFile, cp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const SHARED = ['icons/moss.svg', 'src/fonts/Nunito-Latin.woff2', 'src/fonts/OFL.txt', 'docs/design/home.png', 'docs/design/beside.webp', 'docs/design/social.png'];
// The demo makes its extension with Moss's own code.
const CODE = ['app_icon.js', 'icon_png.js', 'insights_target.js', 'one_host.js', 'reading_preset.js', 'sure_part.js', 'site-recipes.js', 'site-recipes-apps.js', 'site-recipes-daily.js', 'site-recipes-wanted.js', 'zip.js'];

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

// Browsers keep files for a while. A mark that changes with the content stops a new page from
// being shown with an old style sheet.
const names = [];
for (const entry of await readdir(folder, { recursive: true, withFileTypes: true })) {
    if (entry.isFile()) {
        names.push(join(entry.parentPath, entry.name));
    }
}
names.sort();
const hash = createHash('sha256');
for (const name of names) {
    hash.update(await readFile(name));
}
const mark = '?v=' + hash.digest('hex').slice(0, 10);
for (const name of names) {
    if (!name.endsWith('.html') && !name.endsWith('.js')) {
        continue;
    }
    const pattern = name.endsWith('.html') ? /((?:src|href)=")([\w-]+\.\w+)(?=")/g : /(from ')(\.\/[\w./-]+\.js)(?=')/g;
    const text = await readFile(name, 'utf8');
    await writeFile(name, text.replace(pattern, '$1$2' + mark));
}
