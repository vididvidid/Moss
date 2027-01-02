'use strict';
/*
 * Uploading to the Chrome Web Store, against a pretend Google. Nothing leaves the computer.
 */
import assert from 'node:assert/strict';
import { createVerify, generateKeyPairSync } from 'node:crypto';
import { test } from 'node:test';
import { zip } from '../src/lib/zip.js';
import { upload } from '../tools/store-upload.mjs';

const PAIR = generateKeyPairSync('rsa', { modulusLength: 2048 });
const KEY = { client_email: 'robot@example.test', private_key: PAIR.privateKey.export({ type: 'pkcs8', format: 'pem' }) };

/*
 * package_of(manifest) -> a zip with only that manifest
 */
function package_of(manifest) {
    return Buffer.from(zip([{ path: 'manifest.json', content: JSON.stringify(manifest) }]));
}

/*
 * google(status, answers) -> { calls, fetch_impl }: status is the first answer about the item,
 * answers replaces single replies by the end of their address
 */
function google(status, answers = {}) {
    const calls = [];
    const replies = {
        token: [{ access_token: 'pass' }], fetchStatus: [status], upload: [{ uploadState: 'SUCCEEDED' }], publish: [{ state: 'PENDING_REVIEW' }], ...answers,
    };
    const fetch_impl = async function (url, options) {
        const name = /(\w+)$/.exec(url)[1];
        calls.push({ name, url, options });
        const reply = replies[name].length > 1 ? replies[name].shift() : replies[name][0];
        return new Response(JSON.stringify(reply), { status: reply.error ? 400 : 200 });
    };
    return { calls, fetch_impl };
}

/*
 * revision(version, state) -> a struct ItemRevisionStatus
 */
function revision(version, state) {
    return { state, distributionChannels: [{ crxVersion: version, deployPercentage: 100 }] };
}

/*
 * run(version, fake) -> what upload says for a package of that version
 */
function run(version, fake) {
    return upload({ zip: package_of({ version }), key: KEY, publisher: 'pub', item: 'item', fetch_impl: fake.fetch_impl, pause_ms: 0 });
}

/*
 * names(fake) -> the calls in order
 */
function names(fake) {
    return Array.from(fake.calls, function (call) { return call.name; }).join(' ');
}

test('a newer version is uploaded and sent for review', async function () {
    const fake = google({ publishedItemRevisionStatus: revision('0.2.1', 'PUBLISHED') });
    assert.match(await run('0.2.5', fake), /^0\.2\.5 was uploaded.*PENDING_REVIEW/);
    assert.equal(names(fake), 'token fetchStatus upload publish');
    assert.equal(fake.calls[2].url, 'https://chromewebstore.googleapis.com/upload/v2/publishers/pub/items/item:upload');
    assert.equal(fake.calls[2].options.headers.Authorization, 'Bearer pass');
    const [head, body, signature] = fake.calls[0].options.body.get('assertion').split('.');
    assert.ok(createVerify('RSA-SHA256').update(head + '.' + body).verify(PAIR.publicKey, signature, 'base64url'));
    const claims = JSON.parse(Buffer.from(body, 'base64url'));
    assert.deepEqual([claims.iss, claims.scope, claims.exp - claims.iat], [KEY.client_email, 'https://www.googleapis.com/auth/chromewebstore', 600]);
});

test('the same or an older version is not uploaded again', async function () {
    for (const version of ['0.2.5', '0.2.4']) {
        const fake = google({ publishedItemRevisionStatus: revision('0.2.5', 'PUBLISHED') });
        assert.match(await run(version, fake), /already has 0\.2\.5/);
        assert.equal(names(fake), 'token fetchStatus');
    }
});

test('a review that is running is left alone', async function () {
    const status = { publishedItemRevisionStatus: revision('0.2.1', 'PUBLISHED'), submittedItemRevisionStatus: revision('0.2.5', 'PENDING_REVIEW') };
    assert.match(await run('0.2.5', google(status)), /already waiting/);
    const fake = google(status);
    await assert.rejects(run('0.2.6', fake), /0\.2\.5 is still waiting/);
    assert.equal(names(fake), 'token fetchStatus');
});

test('a slow upload is waited for, and a failed one is never published', async function () {
    const slow = google({}, { upload: [{ uploadState: 'IN_PROGRESS' }], fetchStatus: [{}, { lastAsyncUploadState: 'IN_PROGRESS' }, { lastAsyncUploadState: 'SUCCEEDED' }] });
    await run('0.2.5', slow);
    assert.equal(names(slow), 'token fetchStatus upload fetchStatus fetchStatus publish');
    const failed = google({}, { upload: [{ uploadState: 'FAILED' }] });
    await assert.rejects(run('0.2.5', failed), /Nothing was sent for review/);
    assert.ok(!names(failed).includes('publish'));
});

test('a mistake names the reason and keeps the key secret', async function () {
    const fake = google({}, { token: [{ error: 'invalid_grant', error_description: 'Invalid signature.' }] });
    await assert.rejects(run('0.2.5', fake), function (error) {
        return /400: Invalid signature/.test(error.message) && !error.message.includes('PRIVATE');
    });
    await assert.rejects(upload({ zip: package_of({ version: '1.0', key: 'abc' }), key: KEY, publisher: 'p', item: 'i', fetch_impl: fake.fetch_impl }), /without a key/);
});
