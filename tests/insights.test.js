'use strict';
/*
 * Tests for the problems Moss keeps and the reports it sends only after a yes.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { read } from './helpers.js';
import { events_of, forget_insights, INSIGHTS_KEY, insights_on, note_problem, note_use, PROBLEMS_KEY, problem_from, send_insights } from '../src/lib/insights.js';
import { TARGET } from '../src/lib/insights_target.js';

const DAY = 24 * 3600e3;
const NOW = Date.parse('2027-01-10T12:00:00Z');
const YES = { 'insights.on': true };
const ABOUT = { version: '0.2.0', chrome: 140 };

/*
 * fake_storage() -> the data behind a chrome.storage.local stand-in
 */
function fake_storage() {
    const data = {};
    globalThis.chrome = { storage: { local: {
        get: async function (key) { return key in data ? { [key]: structuredClone(data[key]) } : {}; },
        set: async function (patch) { Object.assign(data, structuredClone(patch)); },
        remove: async function (key) { delete data[key]; },
    } } };
    return data;
}

/*
 * moss_error(message) -> an error thrown in Moss's own code
 */
function moss_error(message) {
    const error = new TypeError(message);
    error.stack = 'TypeError: ' + message + '\n    at save (chrome-extension://abcdef/src/lib/store.js:12:5)\n    at https://private.test/page.js:1:1';
    return error;
}

/*
 * with_key(t) — reports have a place to go during one test
 */
function with_key(t) {
    const before = TARGET.key;
    TARGET.key = 'test-key';
    t.after(function () { TARGET.key = before; });
}

test('an error counts only when Moss\'s own files are in it', function () {
    const problem = problem_from(moss_error('No "Ann\'s notes"'), '0.2.0');
    assert.deepEqual(problem.places, ['src/lib/store.js:12:5']);
    assert.equal(problem.type, 'TypeError');
    assert.equal(problem_from(new Error('in a website'), '0.2.0'), null);
    assert.equal(problem_from('text', '0.2.0'), null);
    assert.equal(problem_from(undefined, '0.2.0'), null);
});

test('nothing is counted or sent before a yes, or without a key', async function (t) {
    const data = fake_storage();
    const refuse = async function () { throw new Error('must not send'); };
    assert.equal(insights_on(YES) && TARGET.key === '', false);
    with_key(t);
    for (const settings of [{}, { 'insights.on': false }, { 'insights.on': 'true' }]) {
        await note_use({ seconds: { home: 5 } }, settings, NOW);
        await note_problem(problem_from(moss_error('x'), '0.2.0'), settings);
        assert.equal(await send_insights({ settings, about: ABOUT, now: NOW + DAY, fetch_impl: refuse }), 0);
    }
    assert.equal(INSIGHTS_KEY in data, false);
    assert.equal(data[PROBLEMS_KEY][0].count, 3, 'the list on this computer is kept');
    TARGET.key = '';
    await note_use({ seconds: { home: 5 } }, YES, NOW);
    assert.equal(INSIGHTS_KEY in data, false);
});

test('a report goes out once, when its day is over, with only the promised fields', async function (t) {
    const data = fake_storage();
    with_key(t);
    await note_use({ seconds: { home: 20, 'https://private.test': 9 }, actions: { used: 1, typed: 'secret' } }, YES, NOW);
    await note_use({ seconds: { home: 1e9 } }, YES, NOW);
    const problem = problem_from(moss_error('secret words'), '0.2.0');
    problem.at = NOW;
    await note_problem(problem, YES);
    const sent = [];
    const accept = async function (url, options) {
        sent.push(JSON.parse(options.body));
        assert.equal(options.credentials, 'omit');
        return { ok: true };
    };
    assert.equal(await send_insights({ settings: YES, about: ABOUT, now: NOW, fetch_impl: accept }), 0, 'the day is not over');
    const offline = async function () { throw new Error('offline'); };
    assert.equal(await send_insights({ settings: YES, about: ABOUT, now: NOW + DAY, fetch_impl: offline }), 0);
    assert.equal(await send_insights({ settings: YES, about: ABOUT, now: NOW + DAY + 60e3, fetch_impl: accept }), 0, 'waits an hour after a failed try');
    assert.equal(await send_insights({ settings: YES, about: ABOUT, now: NOW + DAY + 3700e3, fetch_impl: accept }), 1);
    assert.equal(await send_insights({ settings: YES, about: ABOUT, now: NOW + 2 * DAY, fetch_impl: accept }), 0);
    assert.equal(sent.length, 1);
    assert.equal(/secret|private|Ann/.test(JSON.stringify(sent)), false);
    const base = { moss: '0.2.0', chrome: 140, $process_person_profile: false, $geoip_disable: true };
    assert.deepEqual(sent[0].batch[0].properties, { ...base, seconds_home: 140, times_used: 1 });
    assert.deepEqual(sent[0].batch[1].properties, { ...base, problem: 'TypeError at src/lib/store.js:12:5', times: 1 });
    assert.deepEqual(data[INSIGHTS_KEY].days, {});
});

test('days cannot be linked, and a no deletes what was not sent', async function (t) {
    const data = fake_storage();
    with_key(t);
    await note_use({ seconds: { home: 1 } }, YES, NOW);
    await note_use({ seconds: { home: 1 } }, YES, NOW + DAY);
    const days = Object.values(data[INSIGHTS_KEY].days);
    assert.notEqual(days[0].id, days[1].id);
    assert.equal(events_of('2027-01-10', days[0], ABOUT)[0].distinct_id, days[0].id);
    await forget_insights();
    assert.equal(INSIGHTS_KEY in data, false);
});

test('exported extensions never carry the reporting', function () {
    for (const file of ['src/lib/exporter.js', 'src/lib/studio.js', 'src/export/popup.js', 'src/sidepanel/sidepanel.js']) {
        assert.equal(/watch\.js|insights/.test(read(file)), false, file);
    }
});
