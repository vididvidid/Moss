'use strict';
/*
 * The extension that a visitor can take home from the demo, worked out completely before it is
 * shown for review. What is reviewed is the same frozen object that the files are made from.
 *
 * struct choices { parts: struct change[]; size: 0 | 18 | 22 | 26; }       what is picked; size 0: none
 * struct change  { id, label, says, css: string; }
 * struct candidate { host, name, css, script: string; manifest: object; mark: string; }
 */
import { host_match, one_host } from './lib/one_host.js';
import { SIZES } from './lib/reading_preset.js';
import { article_rule, helper_code } from './lib/sure_part.js';

const ICONS = ['16', '48', '128'];

/*
 * freeze(value) -> value, which nothing can change any more
 */
function freeze(value) {
    for (const part of Object.values(value)) {
        if (part !== null && typeof part === 'object') {
            freeze(part);
        }
    }
    return Object.freeze(value);
}

/*
 * chosen_css(choices) -> the style sheet of everything that is picked
 */
export function chosen_css({ parts, size }) {
    const out = [];
    for (const part of parts) {
        out.push(part.css);
    }
    if (size !== 0) {
        out.push('/* The paragraphs of an article, once change.js has found one. */\n' + article_rule(size));
    }
    return out.join('\n\n') + '\n';
}

/*
 * mark_of(text, choices) -> what was typed and picked, to see whether a review still fits
 */
export function mark_of(text, { parts, size }) {
    const ids = [];
    for (const part of parts) {
        ids.push(part.id);
    }
    return [text.trim().toLowerCase(), ids.join('+'), size].join(' ');
}

/*
 * make_candidate(text, choices) -> { candidate, problem }: what would be made for the website that
 * was typed, or null and what is in the way
 */
export function make_candidate(text, choices) {
    const { parts, size } = choices;
    if (parts.length === 0 && size === 0) {
        return { candidate: null, problem: 'Pick a change first.' };
    }
    if (size !== 0 && !SIZES.includes(size)) {
        return { candidate: null, problem: 'Choose ' + SIZES.join(', ') + ' for the text size.' };
    }
    const { host, problem } = one_host(text);
    if (problem !== '') {
        return { candidate: null, problem };
    }
    const says = [];
    for (const part of parts) {
        says.push(part.says);
    }
    if (size !== 0) {
        says.push('Makes the text of an article ' + size + ' pixels, on pages with one plain article');
    }
    const icons = {};
    for (const pixels of ICONS) {
        icons[pixels] = 'icon' + pixels + '.png';
    }
    const content = { matches: [host_match(host)], css: ['change.css'], run_at: 'document_start' };
    if (size !== 0) {
        content.js = ['change.js'];
    }
    const name = 'My changes for ' + host;
    return { problem: '', candidate: freeze({
        host, name, says,
        mark: mark_of(text, choices),
        css: chosen_css(choices),
        script: size === 0 ? '' : '\'use strict\';\n' + helper_code(['keep_while', 'article_here', 'keep_article']) + '\n\nkeep_article();\n',
        manifest: { manifest_version: 3, name: name.slice(0, 75), version: '1.0', description: 'Changes how one website looks. Made on the Moss website.', icons, content_scripts: [content] },
    }) };
}

/*
 * matches_in(manifest) -> every address pattern it runs on, and any other access it asks for
 */
export function matches_in(manifest) {
    const out = [];
    for (const script of manifest.content_scripts || []) {
        out.push(...script.matches);
    }
    return out.concat(manifest.permissions || [], manifest.host_permissions || []);
}

/*
 * files_of(candidate, icons) -> [{ path, content }] for the zip. icons: { [pixels]: png bytes }
 */
export function files_of(candidate, icons) {
    const files = [
        { path: 'manifest.json', content: JSON.stringify(candidate.manifest, null, 4) + '\n' },
        { path: 'change.css', content: candidate.css },
    ];
    if (candidate.script !== '') {
        files.push({ path: 'change.js', content: candidate.script });
    }
    for (const pixels of ICONS) {
        if (!icons[pixels]) {
            throw new Error('The icon of ' + pixels + ' pixels is missing.');
        }
        files.push({ path: candidate.manifest.icons[pixels], content: icons[pixels] });
    }
    return files;
}

/*
 * file_name(host, count) -> the name of the zip; count: how many were made here, this one included
 */
export function file_name(host, count) {
    return host.replaceAll('.', '-') + '-extension' + (count > 1 ? '-' + count : '') + '.zip';
}
