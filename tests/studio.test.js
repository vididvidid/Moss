'use strict';

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Script } from 'node:vm';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { append_entry, collection_items } from '../src/lib/studio-collection.js';
import { template_source } from '../src/lib/studio-templates.js';
import { RECORDER_STARTER, STARTER, compile_studio, recorder_scope_test, studio_action, studio_userscript, validate_studio } from '../src/lib/studio.js';
import { PLACEMENT_META, render_preview_shell } from '../src/lib/preview-shell.js';
import { studio_live_script } from '../src/lib/studio-moss.js';
import { parse_meta } from '../src/lib/meta.js';

/*
 * run(text) -> starter result
 */
async function run(text) {
    const action = new Script(studio_action(STARTER.code) + '\nrun_action').runInNewContext();
    return action({ text });
}

test('Studio starter handles empty, singular and multiline input without browser access', async function () {
    assert.equal(await run(''), '0 words');
    assert.equal(await run('hello'), '1 word');
    assert.equal(await run('hello\nmoss'), '2 words');
    const result = compile_studio(STARTER);
    assert.equal(result.manifest.action.default_popup, 'popup.html');
    assert.equal(result.manifest.permissions, undefined);
    assert.equal(result.manifest.host_permissions, undefined);
    assert.deepEqual(result.files, compile_studio(STARTER).files);
});

test('Studio combines surfaces and strips removed capabilities', function () {
    const spec = { ...STARTER, places: ['panel', 'options', 'menu', 'shortcut', 'page', 'alarm', 'newtab'] };
    const result = compile_studio(spec);
    assert.equal(result.manifest.side_panel.default_path, 'panel.html');
    assert.equal(result.manifest.options_ui.page, 'options.html');
    assert.equal(result.manifest.chrome_url_overrides.newtab, 'newtab.html');
    assert.deepEqual(result.manifest.content_scripts[0].matches, [STARTER.scope]);
    for (const file of result.files) {
        if (file.path.endsWith('.js')) {
            new Script(file.content);
        }
    }
    const panel = compile_studio({ ...spec, places: ['panel'] });
    assert.deepEqual(panel.manifest.permissions, ['sidePanel']);
    assert.equal(panel.manifest.content_scripts, undefined);
    assert.equal(panel.manifest.action.default_popup, undefined);
    const popup = compile_studio({ ...spec, places: ['popup'] });
    assert.equal(popup.manifest.side_panel, undefined);
    assert.equal(popup.manifest.permissions, undefined);
    const shortcut = compile_studio({ ...spec, places: ['shortcut'] });
    assert.equal(shortcut.manifest.commands['studio-action'].suggested_key, undefined);
    assert.equal(popup.manifest.commands, undefined);
    assert.throws(function () { compile_studio({ ...spec, places: ['toolbar', 'popup'] }); }, /same browser action/);
    assert.throws(function () { compile_studio({ ...spec, places: ['popup', 'popup'] }); }, /distinct/);
    assert.throws(function () { compile_studio({ ...spec, scope: '<all_urls>' }); }, /scope/);
});

test('Studio routes separate actions to placements and omits unused bodies', function () {
    const spec = {
        ...STARTER, places: ['popup', 'menu'], bindings: { menu: 'menu-action' },
        actions: [
            { id: 'menu-action', label: 'Uppercase selection', code: 'return input.text.toUpperCase();' },
            { id: 'unused', label: 'Unused', code: 'return "only in source";' },
        ],
    };
    const compiled = compile_studio(spec);
    const files = {};
    for (const file of compiled.files) {
        files[file.path] = file.content;
    }
    assert.match(files['worker.js'], /Uppercase selection/);
    assert.match(files['worker.js'], /toUpperCase/);
    assert.doesNotMatch(files['view.js'], /toUpperCase/);
    assert.doesNotMatch(files['worker.js'] + files['view.js'], /only in source/);
    assert.throws(function () { compile_studio({ ...spec, bindings: { menu: 'missing' } }); }, /bindings\.menu/);
    assert.throws(function () { compile_studio({ ...spec, actions: [spec.actions[0], spec.actions[0]] }); }, /actions\[1\]\.id/);
    new Script(files['worker.js']);
    new Script(files['view.js']);
});

test('Studio source older than the action and capabilities catalogs still builds', function () {
    const spec = validate_studio(STARTER);
    assert.deepEqual(spec.actions, []);
    assert.deepEqual(spec.bindings, {});
    assert.deepEqual(spec.capabilities, []);
    assert.equal(spec.colors, 'system');
    assert.deepEqual(compile_studio(spec).files, compile_studio(STARTER).files);
});

test('Studio CLI leaves a successful export intact after a failed rebuild', function (t) {
    const temporary = mkdtempSync(join(tmpdir(), 'moss-studio-rollback-'));
    t.after(function () { rmSync(temporary, { recursive: true, force: true }); });
    const input = join(temporary, 'studio.json');
    const output = join(temporary, 'build');
    const args = ['tools/moss.js', 'build', input, '--out', output];
    writeFileSync(input, JSON.stringify(STARTER));
    const built = spawnSync(process.execPath, args, { encoding: 'utf8' });
    assert.equal(built.status, 0, built.stderr);
    const previous = readFileSync(join(output, 'view.js'));
    writeFileSync(input, JSON.stringify({ ...STARTER, code: 'return ; x = ;' }));
    const failed = spawnSync(process.execPath, args, { encoding: 'utf8' });
    assert.notEqual(failed.status, 0);
    assert.deepEqual(readFileSync(join(output, 'view.js')), previous);
});

test('Recorder adds debugger access only with device controls and scopes the companion', function () {
    const basic = compile_studio(RECORDER_STARTER);
    assert.deepEqual(basic.manifest.permissions, ['storage']);
    const advanced = compile_studio({
        ...RECORDER_STARTER, automation: { device: true, companion: 'https://second.example.test/path', note: 'Example' },
    });
    assert.ok(advanced.manifest.permissions.includes('debugger'));
    assert.deepEqual(advanced.manifest.content_scripts[0].matches, [RECORDER_STARTER.scope, 'https://second.example.test/*']);
    assert.throws(function () {
        compile_studio({ ...RECORDER_STARTER, automation: { companion: 'https://user:secret@second.example.test/' } });
    }, /without credentials/);
});

test('Action buttons keep their handlers in view bundles and reject missing bindings', function () {
    const base = validate_studio(STARTER);
    const layout = [...base.layout, { id: 'extra-button', text: 'Alternate', type: 'action_button', action: 'second' }];
    const spec = { ...base, layout, actions: [{ id: 'second', label: 'Alternate', code: 'return "alternate result";' }] };
    const exported = compile_studio(spec);
    for (const file of exported.files) {
        if (file.path === 'view.js') {
            assert.match(file.content, /alternate result/);
        }
    }
    assert.throws(function () { compile_studio({ ...spec, actions: [] }); }, /layout\[4\]\.action/);
});

test('Selection menu and toolbar dispatch to current web documents and handle empty or restricted input', async function () {
    const spec = { ...STARTER, places: ['menu', 'toolbar'], code: 'return input.text.toUpperCase();' };
    const events = {};
    const calls = [];
    let restricted = false;
    let selection = '';
    const chrome = {
        runtime: { onInstalled: { addListener: function (callback) { events.installed = callback; } } },
        contextMenus: {
            removeAll: function (callback) { callback(); },
            create: function (options) { events.menu = options; },
            onClicked: { addListener: function (callback) { events.menu_click = callback; } },
        },
        action: { onClicked: { addListener: function (callback) { events.action_click = callback; } } },
        scripting: {
            executeScript: async function (details) {
                if (restricted) {
                    throw new Error('Restricted page');
                }
                calls.push(details);
                return [{ documentId: 'fixture-document', result: selection }];
            },
        },
    };
    const files = compile_studio(spec).files;
    for (const file of files) {
        if (file.path === 'worker.js') {
            new Script(file.content).runInNewContext({ chrome, console: { error: function () {} } });
        }
    }
    events.installed();
    assert.deepEqual(Array.from(events.menu.contexts), ['selection']);
    events.menu_click({ menuItemId: 'studio-action', selectionText: '' }, { id: 4 });
    await new Promise(function (resolve) { setImmediate(resolve); });
    assert.equal(calls[1].args[0], 'Select some text first.');
    assert.deepEqual(Array.from(calls[1].target.documentIds), ['fixture-document']);
    selection = 'fixture';
    events.action_click({ id: 4 });
    await new Promise(function (resolve) { setImmediate(resolve); });
    assert.equal(calls[3].args[0], 'FIXTURE');
    restricted = true;
    events.action_click({ id: 5 });
    await new Promise(function (resolve) { setImmediate(resolve); });
    assert.equal(calls.length, 4);
});

test('Studio packages only the component renderers used by a project', function () {
    const base = validate_studio(STARTER);
    const before = compile_studio(base);
    const expanded = compile_studio({
        ...base, layout: [...base.layout, { id: 'find', type: 'search_list', text: 'Visible value', detail: 'Find' }],
    });
    for (const result of [before, expanded]) {
        for (const file of result.files) {
            if (file.path === 'view.js') {
                assert.equal(file.content.includes('function render_search_list'), result === expanded);
                assert.doesNotMatch(file.content, /function render_help/);
                new Script(file.content);
            }
        }
    }
});

test('Legacy collector preserves the developer example grants and new projects use three grants', function () {
    const fixtures = JSON.parse(readFileSync(new URL('./fixtures/studio-collection.json', import.meta.url)));
    const starter = compile_studio(fixtures.fixtures.legacy);
    const modern = compile_studio(template_source('collector', STARTER));
    assert.deepEqual(modern.manifest.permissions, ['storage', 'sidePanel', 'contextMenus']);
    const manual = JSON.parse(readFileSync(new URL('../examples/selection-collector/moss.json', import.meta.url), 'utf8'));
    assert.deepEqual([...starter.manifest.permissions].sort(), [...manual.manifest.permissions].sort());
    assert.equal(starter.manifest.optional_permissions, undefined);
});

test('Counter and collector fixtures preserve their files and grants', function () {
    const data = JSON.parse(readFileSync(new URL('./fixtures/studio-collection.json', import.meta.url)));
    for (const [name, spec] of Object.entries(data.fixtures)) {
        const result = compile_studio(spec);
        const files = [];
        for (const file of result.files) {
            files.push(file.path);
            assert.equal(file.content.includes(data.trial), false);
        }
        assert.deepEqual({ permissions: result.manifest.permissions || [], files }, data.expected[name]);
    }
});


test('Collection preserves text and refuses overflow without eviction', function () {
    const entries = Array(99).fill('old');
    const full = append_entry(entries, '🌿\nLine two');
    assert.equal(full[0], '🌿\nLine two');
    assert.equal(full.length, 100);
    assert.equal(entries.length, 99);
    assert.throws(function () { append_entry(full, 'new'); }, /full/);
    assert.throws(function () { append_entry([], '  '); });
    assert.throws(function () { append_entry([], 'a'.repeat(4001)); });
    assert.equal(append_entry([], 'a'.repeat(4000)).length, 1);
});


test('Legacy collection entries keep their order and duplicates without modifying the input', function () {
    const old = ['same', 'same'];
    const items = collection_items(old);
    assert.deepEqual(old, ['same', 'same']);
    assert.notEqual(items[0].id, items[1].id);
    assert.deepEqual(collection_items(items), items);
});

test('Release versions advance independently of the source schema', function () {
    const source = { ...STARTER, release: '1.2.0', previous_release: '1.1.9' };
    assert.equal(compile_studio(source).manifest.version, '1.2.0');
    for (const release of ['1.1.9', '1.1.9.0', '1.0', '01.2', '65536', '0']) {
        assert.throws(function () { compile_studio({ ...source, release }); });
    }
});

test('Join broken lines keeps paragraph breaks in the generated action', function () {
    const spec = template_source('lines', STARTER);
    const run = new Script('(function (input) { ' + spec.code + ' })').runInNewContext();
    assert.equal(run({ text: spec.sample }), 'First line second line\n\nNew paragraph');
    assert.equal(run({ text: 'One\r\nTwo\r\n\r\nThree' }), 'One Two\n\nThree');
    compile_studio(spec);
});

test('A retried collection write survives worker replacement without repeating the operation', async function () {
    const result = compile_studio(template_source('collector', STARTER));
    let source;
    for (const file of result.files) {
        if (file.path === 'worker.js') {
            source = file.content;
        }
    }
    const stored = {};
    let failure = 'before';
    const chrome = {
        storage: { onChanged: { addListener: function () {} }, local: {
            get: async function () { return structuredClone(stored); },
            set: async function (patch) {
                if (failure === 'before') {
                    throw new Error('Interrupted before commit');
                }
                Object.assign(stored, structuredClone(patch));
                if (failure === 'after') {
                    throw new Error('Interrupted after commit');
                }
            },
        } },
        runtime: { onStartup: { addListener: function () {} }, onMessage: { addListener: function () {} }, onInstalled: { addListener: function () {} } },
        contextMenus: { onClicked: { addListener: function () {} } },
        sidePanel: { setPanelBehavior: async function () {} },
    };
    const worker = new Script(source + '\nstudio_request');
    const first = worker.runInNewContext({ chrome, console });
    await assert.rejects(first('append', 'Quote', 'operation-1'), /before/);
    assert.equal(stored.studio_entries, undefined);
    failure = 'after';
    await assert.rejects(first('append', 'Quote', 'operation-1'), /after/);
    failure = '';
    const second = worker.runInNewContext({ chrome, console });
    await Promise.all([second('append', 'Quote', 'operation-1'), second('append', 'Quote', 'operation-2')]);
    assert.deepEqual(stored.studio_entries, ['Quote', 'Quote']);
    assert.equal(stored.studio_entries.length, 2);
    assert.equal(stored.studio_items[0].id, 'operation-2');
    assert.equal(stored.studio_items[1].id, 'operation-1');
});


test('Rollback readers retain plain text and stale metadata cannot replace edited values', function () {
    const items = [{ id: 'first', text: 'old' }];
    assert.equal(collection_items(['old'], items)[0].id, 'first');
    assert.equal(collection_items(['new'], items)[0].text, 'new');
    assert.deepEqual(collection_items([], items), []);
});

test('Multi-page and all-sites scope patterns compile and match', function () {
    const multi = compile_studio({ ...STARTER, places: ['page'], scope: 'https://a.example/*, https://b.example/docs/*' });
    assert.deepEqual(multi.manifest.content_scripts[0].matches, ['https://a.example/*', 'https://b.example/docs/*']);
    assert.equal(recorder_scope_test('https://a.example/*, https://b.example/docs/*', new URL('https://b.example/docs/intro')), true);
    assert.equal(recorder_scope_test('https://*/*, http://*/*', new URL('https://any.site.test/page')), true);
    const script = studio_userscript({ ...STARTER, places: ['page'], scope: 'https://a.example/*, https://b.example/docs/*' });
    assert.deepEqual(parse_meta(script).meta.match, ['https://a.example/*', 'https://b.example/docs/*']);
});

test('studio_live_script generates valid Moss scripts for every Studio extension type', function () {
    for (const spec of [
        STARTER,
        template_source('collector', STARTER),
        template_source('page_helper', STARTER),
        RECORDER_STARTER,
    ]) {
        const code = studio_live_script('app_test', spec);
        const parsed = parse_meta(code);
        assert.deepEqual(parsed.errors, [], spec.name);
        assert.equal(parsed.meta.folder, 'Studio extensions');
    }
});

test('render_preview_shell renders all 9 placements without injecting focusable chrome', function () {
    const prev_doc = globalThis.document;
    const FOCUSABLE = new Set(['button', 'input', 'select', 'textarea', 'a']);
    /*
     * make_node(tag) -> minimal DOM node mock
     */
    function make_node(tag) {
        return {
            tagName: tag,
            className: '',
            textContent: '',
            hidden: false,
            dataset: {},
            children: [],
            append: function () {
                for (let i = 0; i < arguments.length; i++) {
                    const arg = arguments[i];
                    if (arg && typeof arg === 'object') {
                        this.children.push(arg);
                    }
                }
            },
            replaceChildren: function () {
                this.children = [];
                this.append.apply(this, arguments);
            },
        };
    }
    /*
     * has_focusable(node) -> true if any descendant is a focusable tag
     */
    function has_focusable(node) {
        if (FOCUSABLE.has(node.tagName)) {
            return true;
        }
        for (const child of node.children) {
            if (has_focusable(child)) {
                return true;
            }
        }
        return false;
    }
    globalThis.document = { createElement: make_node };
    try {
        for (const place of Object.keys(PLACEMENT_META)) {
            const nodes = {
                frame: make_node('div'),
                chrome: make_node('div'),
                webpage: make_node('div'),
                lead: make_node('div'),
            };
            render_preview_shell(nodes, {
                place,
                name: 'Test Extension',
                sample: 'hello moss',
                scope: 'https://example.com/*',
                shortcut_key: 'Ctrl+Shift+Y',
            });
            assert.equal(nodes.frame.dataset.place, place);
            assert.equal(has_focusable(nodes.chrome), false, place + ' chrome');
            assert.equal(has_focusable(nodes.webpage), false, place + ' webpage');
            assert.equal(has_focusable(nodes.lead), false, place + ' lead');
        }
    } finally {
        globalThis.document = prev_doc;
    }
});

test('A recorder with a companion packages everything its site check needs', function () {
    const built = compile_studio({ ...RECORDER_STARTER, automation: { device: false, companion: 'https://second.example.test/path', note: '' } });
    for (const file of built.files) {
        if (file.path === 'page.js') {
            assert.match(file.content, /function parse_scope_patterns/);
        }
    }
});

test('A recorder with a companion packages everything its site check needs', function () {
    const built = compile_studio({ ...RECORDER_STARTER, automation: { device: false, companion: 'https://second.example.test/path', note: '' } });
    for (const file of built.files) {
        if (file.path === 'page.js') {
            assert.match(file.content, /function parse_scope_patterns/);
        }
    }
});
