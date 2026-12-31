'use strict';

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Script } from 'node:vm';
import { STARTER, compile_studio, studio_action } from '../src/lib/studio.js';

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
