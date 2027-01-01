'use strict';
import test from 'node:test';
import assert from 'node:assert/strict';
import { app_icon, icon_url, with_icons } from '../src/lib/app_icon.js';
import { category_names, category_of } from '../src/lib/categories.js';
import { COLLECTIONS } from '../src/lib/collections.js';
import { by_folder, problem_of } from '../src/lib/extensions_list.js';
import { fork_offer, github_offer, offers_for_site, search_market, short_count, site_names } from '../src/lib/market.js';
import { plain_access } from '../src/lib/plain_access.js';
import { mossy_icon } from '../src/lib/site_icon.js';
import { plain_site } from '../src/lib/site_rules.js';

const ENTRY = { id: 7, name: ' Dark\n mode ', description: 'x', users: [{ name: 'Ana' }], total_installs: 5, license: 'MIT',
    code_updated_at: '2026-01-02', code_url: 'https://update.greasyfork.org/scripts/7/Dark.user.js' };

/*
 * with_answer(status, body, run) -> the addresses asked for while fetch is answered by a stand-in
 */
async function with_answer(status, body, run) {
    const real = globalThis.fetch;
    const asked = [];
    globalThis.fetch = async function (url) {
        asked.push(url);
        return new Response(JSON.stringify(typeof body === 'function' ? body(url) : body), { status });
    };
    try {
        await run();
    } finally {
        globalThis.fetch = real;
    }
    return asked;
}

test('every seed has its own steady icon and no two of 500 names look the same', function () {
    const seen = new Set();
    for (let i = 0; i < 500; i++) {
        const svg = app_icon('extension ' + i);
        assert.equal(svg, app_icon('extension ' + i));
        assert.match(svg, /^<svg [^]+<\/svg>$/);
        assert.doesNotMatch(svg, /undefined|INK|SKIN/);
        seen.add(svg);
    }
    assert.ok(seen.size > 485, 'only ' + seen.size + ' different icons');
    assert.match(icon_url(app_icon('a')), /^data:image\/svg\+xml,%3Csvg/);
});

test('exports carry their icon in the files, the manifest and the toolbar button', function () {
    const files = [{ path: 'manifest.json', content: '{"name":"A","action":{"default_title":"A"}}' }, { path: 'a.js', content: '1' }];
    const out = with_icons(files, { 16: new Uint8Array([1]), 128: new Uint8Array([2]) });
    const manifest = JSON.parse(out[0].content);
    assert.deepEqual(manifest.icons, { 16: 'icons/icon16.png', 128: 'icons/icon128.png' });
    assert.deepEqual(manifest.action, { default_title: 'A', default_icon: manifest.icons });
    assert.equal(out.length, 4);
    assert.equal(files[0].content.includes('icons'), false, 'the input is left alone');
});

test('extensions are sorted by subject', function () {
    assert.equal(category_of('YouTube ad remover'), 'Video and music');
    assert.equal(category_of('AI Chat Exporter https://claude.ai/*'), 'AI');
    assert.equal(category_of('Dark mode for example.com'), 'Look and read');
    assert.equal(category_of('Prints a problem codeforces.com'), 'Coding');
    assert.equal(category_of('Something'), 'Tools');
    assert.equal(category_of('Said and available'), 'Tools', 'parts of words do not count');
    for (const offer of COLLECTIONS[0].offers) {
        assert.ok(category_names().includes(offer.folder), offer.folder);
        assert.match(offer.code_url, /^https:\/\/raw\.githubusercontent\.com\/[\w/.-]+\.(js|moss)$/);
    }
});

test('folders show what is on first and keep drafts last', function () {
    const items = [
        { key: 'a', folder: 'Tools', script: { id: 'a', enabled: false } }, { key: 'b', folder: 'Tools', script: { id: 'b', enabled: true } },
        { key: 'c', folder: 'Drafts', script: null }, { key: 'd', folder: 'Zoo', script: { id: 'd', enabled: false } },
    ];
    const folders = by_folder(items);
    assert.deepEqual([...folders.keys()], ['Tools', 'Zoo', 'Drafts']);
    assert.equal(folders.get('Tools')[0].key, 'b');
    assert.equal(problem_of(items[0], { sync_status: { errors: { a: 'Broken\nstack' } } }), 'Broken');
    assert.equal(problem_of(items[1], { script_errors: { b: [{ message: 'Oops' }] } }), 'Oops');
    assert.equal(problem_of(items[2], {}), '');
});

test('the catalog keeps only scripts that can be installed from it', function () {
    const offer = fork_offer(ENTRY);
    assert.equal(offer.name, 'Dark mode');
    assert.equal(offer.author, 'Ana');
    assert.equal(fork_offer({ ...ENTRY, deleted: true }), null);
    assert.equal(fork_offer({ ...ENTRY, code_url: 'https://evil.example/a.user.js' }), null);
    assert.equal(fork_offer({ ...ENTRY, code_url: 'https://update.greasyfork.org.evil.example/scripts/a.user.js' }), null);
    assert.equal(github_offer({ id: 1, full_name: 'a/b/../c' }), null);
    assert.equal(github_offer({ id: 1, full_name: 'ana/tool', name: 'tool', license: { spdx_id: 'NOASSERTION' } }).license, '');
    assert.deepEqual([short_count(942), short_count(58666), short_count(1291775), short_count(2000000)], ['942', '59K', '1.3M', '2M']);
});

test('searches are encoded, and a website falls back to its main name', async function () {
    assert.deepEqual(site_names('www.shop.example.com'), ['shop.example.com', 'example.com']);
    let asked = await with_answer(200, [ENTRY], async function () {
        const answer = await search_market('a&b=c', 'fork', 2);
        assert.equal(answer.offers.length, 1);
        assert.equal(answer.more, false);
    });
    assert.deepEqual(asked, ['https://api.greasyfork.org/en/scripts.json?q=a%26b%3Dc&page=2']);
    asked = await with_answer(200, function (url) { return url.includes('/shop.') ? [] : [ENTRY]; }, async function () {
        assert.equal((await offers_for_site('shop.example.com', 1)).offers.length, 1);
    });
    assert.equal(asked.length, 2);
    await with_answer(429, {}, async function () {
        await assert.rejects(search_market('a', 'github', 1), /Wait a minute/);
    });
});

test('access is said in plain words, once', function () {
    const planned = {
        permissions: [{ name: 'storage' }, { name: 'history' }, { name: 'history' }, { name: 'scripting' }, { name: 'odd' }],
        host_permissions: [{ name: '*://api.github.com/*' }, { name: '*://*.api.github.com/*' }],
    };
    assert.deepEqual(plain_access(planned), ['Remembers its own settings and notes', 'Reads and clears your browsing history', 'Uses Chrome’s “odd”', 'Can contact api.github.com']);
    planned.host_permissions.push({ name: '<all_urls>' });
    assert.equal(plain_access(planned).pop(), 'Can contact any website');
});

test('websites read as plain names only when that means the same', function () {
    assert.equal(plain_site('*://*.example.com/*'), 'example.com');
    assert.equal(plain_site('*://*/*'), 'all websites');
    assert.equal(plain_site('https://example.com/news'), 'https://example.com/news');
    assert.equal(plain_site('https://example.com/*'), 'https://example.com/*');
});

test('moss covers a picture, or a letter when a website has none', function () {
    const picture = decodeURIComponent(mossy_icon('data:image/png;base64,AAAA', 'S', 'full'));
    assert.match(picture, /href="data:image\/png;base64,AAAA"/);
    assert.match(picture, /id="moss-cap"/);
    assert.ok(decodeURIComponent(mossy_icon('data:image/png;base64,AAAA', 'S', 'some')).length < picture.length, 'some moss is less than full');
    assert.match(decodeURIComponent(mossy_icon('', 'S', 'full')), />S<\/text>/);
    assert.match(decodeURIComponent(mossy_icon('', '<', 'full')), /><\/text>/);
});
