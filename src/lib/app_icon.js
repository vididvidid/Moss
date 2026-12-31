'use strict';
/*
 * Every extension gets a face of its own: a small creature put together from a seed, so the
 * same seed always gives the same icon. Extensions that bring an icon keep theirs.
 */

const SKIES = [
    ['#ffd97a', '#ff9f5a'], ['#ffb3c7', '#f0648c'], ['#a8e6ff', '#4a9fe8'], ['#c9f2c0', '#4fb56b'],
    ['#d9c8ff', '#8a63e0'], ['#ffe9c7', '#e8a94f'], ['#b5f0e2', '#2f9e93'], ['#dfe6ee', '#7f90a8'],
    ['#ffc9b0', '#e85d4a'], ['#c5d0ff', '#4c5fd6'], ['#1f4a3a', '#0e2b21'], ['#3b3560', '#1d1836'],
];
const SKINS = ['#3db46d', '#ffffff', '#ffcf4d', '#ff8fa8', '#6cc8ff', '#b592ff', '#ff9a56', '#8fe0c0'];

const BODIES = [
    '<path d="M14 52V34a18 18 0 0 1 36 0v18q0 4-4 4H18q-4 0-4-4Z"/>',
    '<path d="M14 57V33a18 18 0 0 1 36 0v24l-6-5-6 5-6-5-6 5-6-5Z"/>',
    '<path d="M32 13q19 20 19 27a19 17 0 0 1-38 0q0-7 19-27Z"/>',
    '<path d="M21 55a11 11 0 0 1-3-22 15 15 0 0 1 28 0 11 11 0 0 1-3 22Z"/>',
    '<rect x="13" y="21" width="38" height="35" rx="11"/>',
    '<path d="M7 57q1-33 25-33t25 33Z"/>',
    '<circle cx="32" cy="38" r="12"/><circle cx="32" cy="25" r="9"/><circle cx="44" cy="32" r="9"/><circle cx="44" cy="45" r="9"/><circle cx="32" cy="51" r="9"/><circle cx="20" cy="45" r="9"/><circle cx="20" cy="32" r="9"/>',
    '<path d="M12 53V32a10 10 0 0 1 20-3 10 10 0 0 1 20 3v21a5 5 0 0 1-10 0v-3H22v3a5 5 0 0 1-10 0Z"/>',
];

const HATS = [
    '',
    '<path d="M32 22q0-8-3-13" fill="none" stroke="INK" stroke-width="2.4" stroke-linecap="round"/><ellipse cx="28" cy="8" rx="3" ry="4" fill="#f2b544"/>',
    '<path d="M32 21v-9q-9 1-10-7 9-1 10 7 1-8 10-7-1 8-10 7" fill="#3db46d" stroke="#1e7a4c" stroke-width="1.4" stroke-linejoin="round"/>',
    '<path d="M17 27L14 13l12 7ZM47 27l3-14-12 7Z" fill="SKIN"/>',
    '<path d="M22 24Q15 17 18 10q7 4 9 11ZM42 24q7-7 4-14-7 4-9 11Z" fill="#fff6df"/>',
    '<g fill="#3fa34d"><rect x="15" y="17" width="34" height="9" rx="4.5"/><circle cx="20" cy="18" r="5"/><circle cx="28" cy="15" r="5.5"/><circle cx="37" cy="15" r="5.5"/><circle cx="45" cy="18" r="5"/><rect x="17" y="21" width="5" height="12" rx="2.5"/><rect x="42" y="21" width="5" height="9" rx="2.5"/></g>',
];

const EYES = [
    '<g fill="#fff"><ellipse cx="25" cy="36" rx="5" ry="6"/><ellipse cx="39" cy="36" rx="5" ry="6"/></g><g fill="#13201a"><circle cx="26" cy="37" r="3"/><circle cx="40" cy="37" r="3"/></g><g fill="#fff"><circle cx="27" cy="35.6" r="1"/><circle cx="41" cy="35.6" r="1"/></g>',
    '<circle cx="32" cy="35" r="8" fill="#fff"/><circle cx="33" cy="36" r="4.6" fill="#13201a"/><circle cx="35" cy="34" r="1.5" fill="#fff"/>',
    '<g fill="#13201a"><circle cx="25" cy="37" r="2.8"/><circle cx="39" cy="37" r="2.8"/></g>',
    '<path d="M20.500 37q4-5 8 0M35.500 37q4-5 8 0" fill="none" stroke="#13201a" stroke-width="2.4" stroke-linecap="round"/>',
    '<g fill="#fff" stroke="#13201a" stroke-width="2"><circle cx="24.500" cy="36" r="5.500"/><circle cx="39.500" cy="36" r="5.500"/></g><path d="M30 36h4" stroke="#13201a" stroke-width="2"/><g fill="#13201a"><circle cx="25" cy="36.500" r="2.200"/><circle cx="40" cy="36.500" r="2.200"/></g>',
];

const MOUTHS = [
    '<path d="M27 45q5 5 10 0" fill="none" stroke="#13201a" stroke-width="2.200" stroke-linecap="round"/>',
    '<path d="M27 44h10q0 7-5 7t-5-7Z" fill="#13201a"/><path d="M29.500 49q2.500-2 5 0-2.500 3-5 0" fill="#ff7a8a"/>',
    '<path d="M28 46h8" stroke="#13201a" stroke-width="2.200" stroke-linecap="round"/>',
    '<ellipse cx="32" cy="46.500" rx="2.400" ry="2.800" fill="#13201a"/>',
    '<path d="M27 45q5 5 10 0" fill="none" stroke="#13201a" stroke-width="2.200" stroke-linecap="round"/><path d="M31 47.500v3h3v-3.400" fill="#fff" stroke="#13201a" stroke-width="1"/>',
];

/*
 * dice(seed) -> roll(sides): a repeatable stream of numbers from 0 to sides - 1
 */
function dice(seed) {
    let state = 2166136261;
    for (const letter of String(seed)) {
        state = Math.imul(state ^ letter.codePointAt(0), 16777619);
    }
    return function (sides) {
        state = state + 0x6d2b79f5 | 0;
        let mixed = Math.imul(state ^ state >>> 15, 1 | state);
        mixed = mixed + Math.imul(mixed ^ mixed >>> 7, 61 | mixed) ^ mixed;
        return ((mixed ^ mixed >>> 14) >>> 0) % sides;
    };
}

/*
 * app_icon(seed) -> SVG text of the creature for that seed
 */
export function app_icon(seed) {
    const roll = dice(seed);
    const sky = SKIES[roll(SKIES.length)];
    let skin = SKINS[roll(SKINS.length)];
    // The body has to stand out from what is behind it.
    while (sky.includes(skin) || (skin === '#3db46d' && sky[1] === '#4fb56b')) {
        skin = SKINS[roll(SKINS.length)];
    }
    const dark = sky[1] === '#0e2b21' || sky[1] === '#1d1836';
    const hat = HATS[roll(HATS.length)].replaceAll('INK', dark ? '#ffffff' : '#13201a').replaceAll('SKIN', skin);
    const blush = roll(2) ? '<g fill="#ff5d7a" fill-opacity=".35"><circle cx="19.500" cy="43" r="3"/><circle cx="44.500" cy="43" r="3"/></g>' : '';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1">' +
        `<stop stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient></defs>` +
        `<rect width="64" height="64" rx="14.500" fill="url(#s)"/><g fill="${skin}">${BODIES[roll(BODIES.length)]}</g>` +
        hat + blush + EYES[roll(EYES.length)] + MOUTHS[roll(MOUTHS.length)] + '</svg>';
}

/*
 * icon_url(svg) -> an address that <img> can show
 */
export function icon_url(svg) {
    return 'data:image/svg+xml,' + encodeURIComponent(svg);
}

/*
 * with_icons(files, icons) -> export files with icons added and named in the manifest;
 * icons is { size: Uint8Array } from icon_png.js
 */
export function with_icons(files, icons) {
    const names = {};
    const added = [];
    for (const size of Object.keys(icons)) {
        names[size] = `icons/icon${size}.png`;
        added.push({ path: names[size], content: icons[size] });
    }
    const out = [];
    for (const file of files) {
        if (file.path !== 'manifest.json') {
            out.push(file);
            continue;
        }
        const manifest = JSON.parse(file.content);
        manifest.icons = names;
        if (manifest.action) {
            manifest.action.default_icon = names;
        }
        out.push({ ...file, content: JSON.stringify(manifest, null, 4) + '\n' });
    }
    return out.concat(added);
}
