'use strict';
import test from 'node:test';
import assert from 'node:assert/strict';
import { set_header_values } from '../src/lib/formats.js';
import { parse_meta } from '../src/lib/meta.js';
import { SETTINGS, SETTINGS_PAGES } from '../src/lib/settings.js';
import { export_only_places, runs_on_page } from '../src/lib/studio-moss.js';
import { site_label, site_pattern, site_summary } from '../src/lib/site_rules.js';

const USERSCRIPT = '// ==UserScript==\n// @name  Old\n// @name:de  Alt\n// @match https://a.example/*\n// @grant none\n// @match https://b.example/*\n// ==/UserScript==\nrun("// @name untouched");\n';
const MOSS = '// ==Moss==\n// name: Old\n// # a note\n// match:\n//   - https://a.example/*\n//   - https://b.example/*\n// use:\n//   - moss/ui/toast as toast\n// ==/Moss==\nrun();\n';

test('Header fields change one key and leave every other line alone', function () {
    const renamed = set_header_values(USERSCRIPT, 'name', ['New\nname']);
    assert.equal(parse_meta(renamed).meta.name, 'New name');
    assert.ok(renamed.includes('// @name:de  Alt'));
    assert.ok(renamed.endsWith('run("// @name untouched");\n'));
    const sites = set_header_values(USERSCRIPT, 'match', ['https://c.example/*']);
    assert.deepEqual(parse_meta(sites).meta.match, ['https://c.example/*']);
    assert.ok(sites.includes('// @grant none'));
    const list = set_header_values(MOSS, 'match', ['https://c.example/*', 'https://d.example/*']);
    assert.deepEqual(parse_meta(list).meta.match, ['https://c.example/*', 'https://d.example/*']);
    assert.equal(parse_meta(list).meta.use.length, 1);
    assert.ok(list.includes('// # a note'));
    assert.deepEqual(parse_meta(set_header_values(MOSS, 'match', [])).meta.match, []);
    assert.equal(parse_meta(set_header_values(MOSS, 'description', ['Says $& hello'])).meta.description, 'Says $& hello');
    assert.equal(set_header_values(USERSCRIPT.replaceAll('\n', '\r\n'), 'name', ['X']).replaceAll('\r\n', '').includes('\n'), false);
});

test('Websites can be typed the way people say them', function () {
    assert.equal(site_pattern('example.com'), '*://*.example.com/*');
    assert.equal(site_pattern(' www.Example.com/ '), '*://*.example.com/*');
    assert.equal(site_pattern('https://example.com/news'), 'https://example.com/news');
    assert.equal(site_pattern('https://example.com'), 'https://example.com/*');
    assert.equal(site_pattern('https://example.com/news/'), 'https://example.com/news/*');
    assert.equal(site_pattern('all websites'), '*://*/*');
    assert.equal(site_pattern('https://*.example.com/*'), 'https://*.example.com/*');
    assert.throws(function () { site_pattern('my favourite page'); }, /not a website/);
    assert.equal(site_label('*://*.example.com/*'), 'example.com');
    assert.equal(site_summary({ sandbox: 'isolated', match: ['https://a.example/*', 'https://a.example/b*', 'https://b.example/*', 'https://c.example/*'], include: [] }), 'a.example, b.example and 1 more');
    assert.equal(site_summary({ sandbox: 'extension', match: [], include: [] }), 'Works in the background');
});

test('Every setting is on exactly one settings page', function () {
    const seen = {};
    const ids = new Set();
    for (const group of SETTINGS_PAGES) {
        for (const page of group.items) {
            assert.equal(ids.has(page.id), false);
            ids.add(page.id);
            for (const section of page.sections || []) {
                seen[section] = (seen[section] || 0) + 1;
            }
        }
    }
    for (const def of SETTINGS) {
        assert.equal(seen[def.section], 1, def.key);
    }
});

test('Use tells which placements have to wait for an export', function () {
    const page = { places: ['page'], capabilities: [], automation: undefined };
    assert.equal(runs_on_page(page), true);
    assert.deepEqual(export_only_places(page), []);
    assert.equal(runs_on_page({ ...page, automation: { device: true } }), false);
    assert.deepEqual(export_only_places({ places: ['popup', 'newtab', 'alarm'], capabilities: [] }), ['newtab', 'alarm']);
    assert.deepEqual(export_only_places({ places: ['page', 'panel'], capabilities: ['collection'] }), ['page']);
});
