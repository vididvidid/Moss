'use strict';

import test from 'node:test';
import assert from 'node:assert/strict';
import { arrange, inventory, page_slice, site_recipe } from '../src/popup/library.js';
import { resolve_settings } from '../src/lib/settings.js';
import { parse_meta } from '../src/lib/meta.js';

test('Library keeps existing order, stable pins, site eligibility and searchable live commands', function () {
    const stored = {};
    for (let i = 0; i < 100; i++) {
        const site = i < 20 ? 'study' : 'other';
        const code = '// ==Moss==\n// name: Reading\n// folder: School\n// match: https://' + site + '.example/*\n// ==/Moss==';
        stored[i] = { id: String(i), enabled: i !== 3, code };
    }
    const all = inventory(stored, resolve_settings({}), 'https://study.example/', [{ script_id: '0', caption: 'Speak' }]);
    const saved = { order: ['5', '4', '5'], pins: ['gone', '0', '0', '1', '2', '4'] };
    const result = arrange(all, saved, false);
    assert.equal(result.order.length, 100);
    assert.equal(result.site.length, 17);
    assert.deepEqual(result.site.slice(0, 2), ['5', '4']);
    assert.deepEqual(result.pins, ['0', '1', '2']);
    assert.equal(result.folders.get('School').length, 100);
    assert.match(result.lookup.get('0').search, /speak/);
    assert.equal(arrange(all, saved, true).site.length, 16);
    assert.equal(result.lookup.get('20').here, false);
});

test('Reading starters are origin guarded, scoped and omit path and query', function () {
    for (const kind of ['hide', 'text']) {
        const code = site_recipe(kind, 'https://study.example:8443/personal?secret');
        assert.deepEqual(parse_meta(code).meta.match, ['https://study.example/*']);
        assert.match(code, /location.origin === "https:\/\/study.example:8443"/);
        assert.doesNotMatch(code, /personal|secret/);
        assert.throws(function () { site_recipe(kind, 'chrome://extensions/'); });
    }
});

test('A site exclusion is distinct from a missing match and global tools remain available', function () {
    const code = '// ==Moss==\n// name: Reader\n// match: https://study.example/*\n// exclude: https://study.example/private/*\n// ==/Moss==';
    const scripts = {
        reader: { id: 'reader', code, enabled: true },
        global: { id: 'global', code: '// ==Moss==\n// name: Background\n// sandbox: extension\n// ==/Moss==', enabled: true },
    };
    const entries = inventory(scripts, resolve_settings({}), 'https://study.example/private/one', []);
    assert.equal(entries[0].match, 'excluded');
    assert.equal(entries[1].here, true);
    assert.equal(inventory(scripts, resolve_settings({}), 'https://other.example/', [])[0].match, 'unmatched');
});


test('Paging handles empty and trimmed libraries without exceeding six visible tools', function () {
    for (const count of [0, 2, 6, 9, 17, 20, 100]) {
        const ids = Array.from({ length: count }, function (_, index) { return index; });
        const last = page_slice(ids, 100);
        assert.equal(last.total, Math.ceil(count / 6));
        assert.ok(last.ids.length <= 6);
        assert.equal(last.ids.length + last.page * 6, count);
        assert.equal(page_slice(ids, -1).page, 0);
    }
    assert.equal(page_slice([1, 2, 3, 4, 5, 6], 1).page, 0);
});

test('Search indexes aliases and drops stale menu commands', function () {
    const scripts = { one: { id: 'one', code: '// ==Moss==\n// name: Reader\n// use: moss/ui/toast as notify\n// ==/Moss==' } };
    const settings = resolve_settings({});
    const entries = inventory(scripts, settings, '', [{ script_id: 'one', caption: 'Speak' }]);
    assert.match(entries[0].search, /notify/);
    assert.match(entries[0].search, /speak/);
    assert.doesNotMatch(inventory(scripts, settings, '', [])[0].search, /speak/);
});
