'use strict';

import { with_blocked_pages } from '../lib/bundler.js';
import { parse_meta, match_status } from '../lib/meta.js';

const SYMBOLS = [
    [/focus|page tools/i, 'focus'], [/hide|block/i, 'hide'], [/clean|clear|fire/i, 'clean'],
    [/note|write/i, 'note'], [/speech|aloud|audio/i, 'audio'], [/save|bookmark|quote/i, 'save'],
    [/translat/i, 'translate'], [/highlight/i, 'highlight'], [/text|font/i, 'text'], [/time|clock/i, 'clock'], [/count/i, 'count'],
    [/print/i, 'print'], [/rotat/i, 'rotate'], [/follow|record/i, 'record'],
    [/read|article/i, 'read'], [/image|photo/i, 'photo'], [/mail/i, 'mail'], [/link/i, 'link'],
];

/*
 * symbol(name) -> a known symbol or a stable fallback initial
 */
function symbol(name) {
    for (const [pattern, key] of SYMBOLS) {
        if (pattern.test(name)) {
            return key;
        }
    }
    return '';
}

/*
 * inventory(stored, settings, url, commands) -> a single entry per installed script
 */
export function inventory(stored, settings, url, commands) {
    const entries = [];
    const names = new Map();
    const menus = new Map();
    for (const command of commands) {
        if (!menus.has(command.script_id)) {
            menus.set(command.script_id, []);
        }
        menus.get(command.script_id).push(command);
    }
    for (const script of Object.values(stored)) {
        const meta = parse_meta(script.code).meta;
        const options = with_blocked_pages(script.options || {}, settings);
        const mode = options.sandbox || meta.sandbox;
        const global = mode === 'extension' && !meta.match.length && !meta.include.length && !(options.matches || []).length;
        const match = global ? 'included' : (url ? match_status(meta, url, options) : 'unmatched');
        const here = match === 'included';
        const name = meta.name || 'Unnamed script';
        const folder = meta.folder || (mode === 'extension' ? 'Background' : 'Page tools');
        const actions = menus.get(script.id) || [];
        const keywords = [name, meta.description, folder, meta.author, ...meta.tag, ...meta.match, ...meta.include];
        for (const module of meta.use) {
            keywords.push(module.name, module.alias || '');
        }
        for (const action of actions) {
            keywords.push(action.caption);
        }
        names.set(name, (names.get(name) || 0) + 1);
        entries.push({
            id: script.id, name, folder, mode, here, match, script, actions, meta,
            symbol: symbol(name), search: keywords.join(' ').toLowerCase(),
        });
    }
    for (const entry of entries) {
        entry.duplicate = names.get(entry.name) > 1;
    }
    return entries;
}

/*
 * arrange(entries, saved, hide_disabled) -> restore stable positions and drop removed tools
 */
export function arrange(entries, saved, hide_disabled) {
    const lookup = new Map();
    const folders = new Map();
    for (const entry of entries) {
        lookup.set(entry.id, entry);
    }
    const order = new Set();
    const pins = new Set();
    for (const id of Array.isArray(saved.order) ? saved.order : []) {
        if (lookup.has(id)) {
            order.add(id);
        }
    }
    for (const id of Array.isArray(saved.pins) ? saved.pins : []) {
        if (lookup.has(id) && pins.size < 3) {
            pins.add(id);
        }
    }
    const site = [];
    for (const id of lookup.keys()) {
        order.add(id);
    }
    for (const id of order) {
        const entry = lookup.get(id);
        if (!folders.has(entry.folder)) {
            folders.set(entry.folder, []);
        }
        folders.get(entry.folder).push(id);
        if (!pins.has(id) && entry.here && (entry.script.enabled || !hide_disabled)) {
            site.push(id);
        }
    }
    return { order: [...order], pins: [...pins], lookup, folders, site };
}

/*
 * page_slice(ids, index) -> bound the visible page after edits and removals
 */
export function page_slice(ids, index) {
    const total = Math.ceil(ids.length / 6);
    const page = Math.max(0, Math.min(Number.isInteger(index) ? index : 0, total - 1));
    return { total, page, ids: ids.slice(page * 6, page * 6 + 6) };
}

/*
 * site_recipe(kind, url) -> editable, disabled-by-default starter for the current origin
 */
export function site_recipe(kind, url) {
    const site = new URL(url);
    if (!['https:', 'http:'].includes(site.protocol)) {
        throw new Error('Open a website to make a change.');
    }
    const hide = kind === 'hide';
    const name = hide ? 'Hide comments' : 'Larger article text';
    const description = hide ? 'Hide sections marked as comments. Some sites use different labels.' :
        'Use larger type and more line spacing in article paragraphs.';
    const rule = hide ? 'section.comments, aside.comments, section#comments, section[aria-label="Comments"] { display:none!important }' :
        'article p { font-size: max(20px, 1.15rem)!important; line-height: 1.65!important }';
    return [
        '// ==Moss==', '// name: ' + name + ' · ' + site.hostname, '// description: ' + description,
        '// folder: Reading', '// match: ' + site.protocol + '//' + site.hostname + '/*',
        '// noframes:', '// ==/Moss==', '',
        'if (location.origin === ' + JSON.stringify(site.origin) + ') {',
        '    GM_addStyle(' + JSON.stringify(rule) + ');', '}', '',
    ].join('\n');
}
