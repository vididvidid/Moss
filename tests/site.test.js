'use strict';
/*
 * The website: what its demo would put in a file, which addresses it accepts, and the two local
 * checks that send nothing. The files are tested as they are published, built by tools/site.mjs.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { host_match, one_host } from '../src/lib/one_host.js';
import { ADDRESSES, OLD_MATCH, TYPED } from './fixtures/scope.mjs';

const ROOT = join(import.meta.dirname, '..');
const temp = mkdtempSync(join(tmpdir(), 'moss-site-'));
const SITE = join(temp, 'site');
execFileSync(process.execPath, [join(ROOT, 'tools/site.mjs'), SITE]);
writeFileSync(join(SITE, 'package.json'), '{"type":"module"}');
const { file_name, files_of, make_candidate, mark_of, matches_in } = await import(join(SITE, 'candidate.js'));
const { EXPERIMENT, group_of, page_for } = await import(join(SITE, 'headline.js'));
const { OUTCOMES, tell } = await import(join(SITE, 'outcomes.js'));
after(function () { rmSync(temp, { recursive: true, force: true }); });

const PARTS = [];
for (const id of ['dark', 'ads', 'big', 'read']) {
    PARTS.push({ id, label: id, says: 'Says ' + id, css: '.' + id + ' {}' });
}

/*
 * runs_on(pattern, address) -> whether Chrome would run it there, for patterns with a whole path
 */
function runs_on(pattern, address) {
    const [, scheme, host] = /^([a-z*]+):\/\/([^/]+)\/\*$/.exec(pattern);
    const url = new URL(address);
    const fits = host.startsWith('*.') ? url.hostname === host.slice(2) || url.hostname.endsWith(host.slice(1)) : url.hostname === host;
    return fits && (scheme === '*' || scheme + ':' === url.protocol);
}

test('one secure website is taken exactly as typed', function () {
    for (const [text, host] of [['www.reader.test', 'www.reader.test'], ['reader.test', 'reader.test'], [' HTTPS://WWW.Reader.test/ ', 'www.reader.test'], ['bücher.example', 'xn--bcher-kva.example']]) {
        assert.deepEqual(one_host(text), { host, problem: '' }, text);
    }
});

test('anything that could mean something else is refused', function () {
    const wrong = ['', ' ', 'reader', 'http://reader.test', 'ftp://reader.test', 'https://me:pw@reader.test', 'me@reader.test', 'reader.test:8443', 'https://reader.test:443',
        'reader.test/news', 'reader.test/?a=1', 'reader.test?a', 'reader.test#top', '*.reader.test', '-a.reader.test', 'a-.reader.test', 'a..test', 'reader.test.', '127.0.0.1', '[::1]',
        'two words.test', 'reader.test, other.test', 'https://https://reader.test', 'chrome://extensions', 'reader.test\\x', 'a'.repeat(64) + '.test', 'localhost'];
    for (const text of wrong) {
        const found = one_host(text);
        assert.equal(found.host, '', text);
        assert.ok(found.problem.length > 10, text);
    }
});

test('the new pattern runs on the typed website only, unlike the old one', function () {
    const pattern = host_match(one_host(TYPED).host);
    assert.equal(pattern, 'https://www.reader.test/*');
    for (const { url, before, wanted } of ADDRESSES) {
        assert.equal(runs_on(OLD_MATCH, url), before, 'before: ' + url);
        assert.equal(runs_on(pattern, url), wanted, 'now: ' + url);
    }
});

test('every choice makes files that are exactly what was reviewed', function () {
    const icons = { 16: 'a', 48: 'b', 128: 'c' };
    for (let bits = 0; bits < 16; bits++) {
        for (const size of [0, 18, 22, 26]) {
            const parts = [];
            for (let i = 0; i < PARTS.length; i++) {
                if (bits & (1 << i)) {
                    parts.push(PARTS[i]);
                }
            }
            const { candidate, problem } = make_candidate(TYPED, { parts, size });
            if (bits === 0 && size === 0) {
                assert.equal(candidate, null);
                assert.match(problem, /Pick a change/);
                continue;
            }
            assert.ok(Object.isFrozen(candidate) && Object.isFrozen(candidate.manifest.content_scripts[0].matches));
            assert.deepEqual(matches_in(candidate.manifest), ['https://www.reader.test/*']);
            assert.equal(candidate.says.length, parts.length + (size === 0 ? 0 : 1));
            const files = files_of(candidate, icons);
            const manifest = JSON.parse(files[0].content);
            assert.deepEqual(manifest, JSON.parse(JSON.stringify(candidate.manifest)));
            assert.ok(!('permissions' in manifest) && !('host_permissions' in manifest));
            assert.equal(files[1].content, candidate.css);
            const named = new Set([...Object.values(manifest.icons), ...manifest.content_scripts[0].css, ...(manifest.content_scripts[0].js || []), 'manifest.json']);
            const given = new Set();
            for (const file of files) {
                given.add(file.path);
            }
            assert.deepEqual(given, named, 'every named file is there, and no other');
            if (size !== 0) {
                new Function(candidate.script); // throws when it is not valid
                assert.ok(candidate.css.includes('font-size: ' + size + 'px'));
            }
        }
    }
    assert.match(make_candidate(TYPED, { parts: [], size: 23 }).problem, /18, 22, 26/);
    assert.equal(make_candidate('reader.test/news', { parts: [PARTS[0]], size: 0 }).candidate, null);
    assert.throws(function () { files_of(make_candidate(TYPED, { parts: [PARTS[0]], size: 0 }).candidate, { 16: 'a' }); }, /icon/);
});

test('a review stops fitting when anything changes, and file names do not repeat', function () {
    const before = mark_of(TYPED, { parts: [PARTS[0]], size: 0 });
    assert.equal(mark_of(' WWW.reader.test', { parts: [PARTS[0]], size: 0 }), before);
    for (const [text, choices] of [['reader.test', { parts: [PARTS[0]], size: 0 }], [TYPED, { parts: [PARTS[1]], size: 0 }], [TYPED, { parts: [PARTS[0]], size: 18 }]]) {
        assert.notEqual(mark_of(text, choices), before);
    }
    assert.deepEqual([file_name(TYPED, 1), file_name(TYPED, 2)], ['www-reader-test-extension.zip', 'www-reader-test-extension-2.zip']);
});

test('outcomes are fixed words for this page alone', function () {
    const heard = [];
    globalThis.document = { dispatchEvent: function (event) { heard.push(event.detail); } };
    globalThis.CustomEvent = globalThis.CustomEvent || class { constructor(type, options) { Object.assign(this, { type, detail: options.detail }); } };
    for (const name of OUTCOMES) {
        tell(name);
    }
    assert.throws(function () { tell('https://private.example/?token=1'); });
    delete globalThis.document;
    assert.deepEqual(heard, OUTCOMES);
    const visits = readFileSync(join(ROOT, 'site/visits.js'), 'utf8');
    assert.ok(!visits.includes('moss-outcome') && !/headline/.test(visits), 'nothing of it is counted');
    assert.ok(!/fetch\(|sendBeacon|XMLHttpRequest/.test(readFileSync(join(ROOT, 'site/outcomes.js'), 'utf8') + readFileSync(join(ROOT, 'site/try.js'), 'utf8')), 'the demo sends nothing');
});

test('the headline experiment is off, and would be fair', function () {
    assert.equal(EXPERIMENT.on, false);
    const html = readFileSync(join(ROOT, 'site/index.html'), 'utf8');
    assert.ok(!html.includes('headline.js') && !readFileSync(join(ROOT, 'site/try.js'), 'utf8').includes('headline.js'), 'no page loads it');
    assert.equal(page_for(html, 0), html, 'the first headline is the one that is there');
    const other = page_for(html, 1);
    assert.equal(other.replace(EXPERIMENT.headlines[1], EXPERIMENT.headlines[0]), html, 'only the headline differs');
    const trial = { ...EXPERIMENT, on: true };
    let second = 0;
    for (let i = 0; i < 10000; i++) {
        const visit = 'visit-' + i;
        assert.equal(group_of(visit), 0);
        assert.equal(group_of(visit, trial), group_of(visit, trial));
        second += group_of(visit, trial);
    }
    assert.ok(second > 4800 && second < 5200, 'about half: ' + second);
});

test('the guide page is complete where it is published', function () {
    const html = readFileSync(join(SITE, 'larger-article-text.html'), 'utf8');
    assert.match(html, /<link rel="canonical" href="https:\/\/vididvidid\.github\.io\/Moss\/larger-article-text\.html">/);
    for (const match of html.matchAll(/(?:href|src)="([^"#:?]+)(?:[?#][^"]*)?"/g)) {
        assert.ok(!match[1].startsWith('/'), 'it works below /Moss/: ' + match[1]);
        assert.ok(existsSync(join(SITE, match[1])), match[1]);
    }
    assert.ok(existsSync(join(SITE, 'social.png')));
    for (const match of html.matchAll(/blob\/main\/([^"#]+)/g)) {
        assert.ok(existsSync(join(ROOT, match[1])), match[1]);
    }
});
