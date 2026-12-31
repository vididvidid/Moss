'use strict';
/*
 * Studio's Contents and Saved data tabs: what an extension is made of and what it stored.
 */
import { build, plan } from '../lib/bundler.js';
import { parse_meta } from '../lib/meta.js';
import * as store from '../lib/store.js';
import { FEATURES } from '../shared/features.js';
import { highlight } from '../dashboard/highlight.js';
import { $, app, byte_size, current, format_size, h, reason_list, script_uses, sources, toast, value_or } from '../workspace/common.js';

/*
 * render_module_bundle() — Contents tab for a module: what it requires, pulls in, and who uses it
 */
export function render_module_bundle() {
    const src = $('code').value;
    const deps = [];
    for (const m of src.matchAll(/\brequire\(\s*['"]([^'"]+)['"]\s*\)/g)) {
        deps.push({ name: m[1], reason: '' });
    }
    const features = [];
    for (const name of Object.keys(FEATURES)) {
        if (FEATURES[name].detect.test(src)) {
            features.push(name);
        }
    }
    const users = [];
    for (const id of Object.keys(app.scripts)) {
        if (script_uses(app.scripts[id], app.sel.id)) {
            users.push(h('li', null, parse_meta(app.scripts[id].code).meta.name));
        }
    }
    $('bundle').replaceChildren(h('div', { class: 'bundle' },
        h('h3', null, 'Requires'), reason_list(deps, 'No other modules.'),
        h('h3', null, 'Pulls in runtime features'),
        h('p', null, features.length > 0 ? features.join(', ') : h('span', { class: 'hint' }, 'none — it adds nothing beyond its own code')),
        h('h3', null, 'Used by'),
        users.length > 0 ? h('ul', { class: 'reasons' }, users) : h('p', { class: 'hint' }, 'No extensions yet.'),
        h('h3', null, 'Size'), h('p', null, format_size(byte_size(src)))));
}

/*
 * how_it_runs(p) -> the definition list at the top of a script's Contents tab
 */
export function how_it_runs(p) {
    const bridges = {
        port: 'port to the extension',
        window: 'sandboxed iframe in the background runner',
        none: 'none (no privileged features used)',
    };
    const rows = [
        h('dt', null, 'Sandbox'), h('dd', null, h('span', { class: `chip ${p.mode}` }, p.mode)),
        h('dt', null, 'Bridge'), h('dd', null, value_or(bridges[p.transport], p.transport)),
        h('dt', null, 'Injection'), h('dd', null, p.inject),
        h('dt', null, 'Strict mode'), h('dd', null, p.strict ? 'on' : 'off (add // @strict to turn it on)'),
    ];
    const t = p.targets;
    if (t === null) {
        rows.push(h('dt', null, 'Where'), h('dd', null, 'background, no page'));
        return h('dl', { class: 'kv' }, rows);
    }
    rows.push(h('dt', null, 'Matches'), h('dd', null, t.matches.join(', ')));
    if (t.include_globs.length > 0) {
        rows.push(h('dt', null, 'Include globs'), h('dd', null, t.include_globs.join(', ')));
    }
    if (t.exclude_matches.length > 0 || t.exclude_globs.length > 0) {
        rows.push(h('dt', null, 'Excludes'), h('dd', null, t.exclude_matches.concat(t.exclude_globs).join(', ')));
    }
    if (t.filter !== null) {
        rows.push(h('dt', null, 'URL filter'), h('dd', null, 'checked at runtime (regex or mixed @match/@include rules)'));
    }
    rows.push(h('dt', null, 'Run at'), h('dd', null, t.run_at.replace('_', '-')));
    rows.push(h('dt', null, 'Frames'), h('dd', null, t.all_frames ? 'all frames' : 'top frame only'));
    return h('dl', { class: 'kv' }, rows);
}

/*
 * render_bundle(given) — fill the Contents tab (given: a plan already computed, or null)
 */
export async function render_bundle(given) {
    if (app.sel.kind !== 'script') {
        render_module_bundle();
        return;
    }
    const draft = Object.assign({}, current(), { code: $('code').value });
    const p = given !== null ? given : await plan(draft, { sources: sources(), settings: app.settings, device_enabled: chrome.runtime.getManifest().permissions.includes('debugger') });

    /*
     * show_generated() — build the bundle and show its code
     */
    async function show_generated() {
        try {
            const code = await build(p, { sources: sources(), script: draft, token: '•••', settings: app.settings });
            const pre = h('pre', { class: 'generated' });
            pre.innerHTML = highlight(code);
            $('generated').replaceChildren(h('p', { class: 'hint' }, `${format_size(byte_size(code))} injected`), pre);
        } catch (e) {
            $('generated').replaceChildren(h('p', { class: 'error' }, e.message));
        }
    }

    const features = [];
    for (const f of p.features) {
        features.push(h('li', null, h('strong', null, FEATURES[f.name].label), h('span', { class: 'why' }, f.reason)));
    }
    const modules = [];
    for (const m of p.modules) {
        modules.push(h('li', null, h('code', null, m.name), h('span', { class: 'size' }, format_size(byte_size(m.src)))));
    }
    $('bundle').replaceChildren(h('div', { class: 'bundle' },
        h('h3', null, 'How it runs'),
        how_it_runs(p),
        h('h3', null, 'Runtime features'),
        features.length > 0 ? h('ul', { class: 'reasons' }, features) : h('p', { class: 'hint' }, 'none'),
        h('h3', null, 'Modules'),
        modules.length > 0 ? h('ul', { class: 'reasons' }, modules) : h('p', { class: 'hint' }, 'none'),
        h('h3', null, 'Browser permissions'),
        reason_list(p.permissions.concat(p.host_permissions)),
        p.errors.length > 0 ? [h('h3', null, 'Errors'), h('p', { class: 'error' }, p.errors.join('\n'))] : null,
        h('div', { class: 'row' }, h('button', { class: 'btn', on_click: show_generated }, 'Show generated code')),
        h('div', { id: 'generated' })));
}

/*
 * render_values() — show the selected script's GM values as JSON
 */
export async function render_values() {
    $('values').value = JSON.stringify(await store.load_values(app.sel.id), null, 2);
}

/*
 * save_values() — store the edited JSON
 */
export async function save_values() {
    try {
        await store.save_values(app.sel.id, JSON.parse($('values').value || '{}'));
        toast('Values saved — open pages see them after a reload');
    } catch (e) {
        toast(`Not valid JSON: ${e.message}`, 'error');
    }
}

/*
 * clear_values() — forget every stored value of the script
 */
export async function clear_values() {
    if (!confirm('Clear everything this extension has saved?')) {
        return;
    }
    await store.save_values(app.sel.id, {});
    render_values();
}
