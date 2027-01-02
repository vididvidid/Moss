'use strict';
/*
 * Uploads a finished package to the Chrome Web Store and sends it to Google for review. Used by
 * .github/workflows/checks.yml after a release. Google still decides when people get it.
 *
 *     node tools/store-upload.mjs <moss.zip>
 *
 * CWS_KEY        the JSON key of the Google service account that may upload
 * CWS_PUBLISHER  the publisher ID, from Settings in the developer dashboard
 * CWS_ITEM       the ID of the extension
 *
 * It does nothing when the store already has this version or a newer one. Nothing secret is printed.
 */
import { createSign } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { compare_versions } from '../src/lib/updater.js';
import { read_zip } from './read_zip.mjs';

const STORE = 'https://chromewebstore.googleapis.com/';
const TOKENS = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/chromewebstore';
const MOST_TRIES = 30;

/*
 * encoded(value) -> value as the base64url JSON that a signed request is made of
 */
function encoded(value) {
    return Buffer.from(JSON.stringify(value)).toString('base64url');
}

/*
 * ask(fetch_impl, url, options) -> the JSON answer; throws with what Google says went wrong
 */
async function ask(fetch_impl, url, options) {
    const response = await fetch_impl(url, options);
    const text = await response.text();
    let answer = {};
    try {
        answer = JSON.parse(text);
    } catch (error) {
        answer = {};
    }
    if (!response.ok) {
        const reason = answer.error_description || (answer.error && answer.error.message) || 'no reason given';
        throw new Error('Google answered ' + response.status + ': ' + reason);
    }
    return answer;
}

/*
 * get_token(key, fetch_impl, now) -> a pass for the store that is valid for ten minutes
 */
export async function get_token(key, fetch_impl, now) {
    const seconds = Math.floor(now / 1000);
    const unsigned = encoded({ alg: 'RS256', typ: 'JWT' }) + '.' + encoded({ iss: key.client_email, scope: SCOPE, aud: TOKENS, iat: seconds, exp: seconds + 600 });
    const signature = createSign('RSA-SHA256').update(unsigned).sign(key.private_key, 'base64url');
    const body = new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: unsigned + '.' + signature });
    return (await ask(fetch_impl, TOKENS, { method: 'POST', body })).access_token;
}

/*
 * version_in(revision) -> the version of a struct ItemRevisionStatus, or ''
 */
function version_in(revision) {
    const channels = (revision && revision.distributionChannels) || [];
    return channels.length > 0 ? channels[0].crxVersion : '';
}

/*
 * upload(given) -> what happened, in one sentence.
 * given: { zip: Buffer, key, publisher, item, fetch_impl, pause_ms }
 */
export async function upload(given) {
    const fetch_impl = given.fetch_impl || fetch;
    const manifest = JSON.parse(new Map(read_zip(given.zip)).get('manifest.json'));
    if (manifest.key !== undefined) {
        throw new Error('This is the package for installing by hand. The store needs the one without a key.');
    }
    const version = manifest.version;
    const name = 'v2/publishers/' + encodeURIComponent(given.publisher) + '/items/' + encodeURIComponent(given.item);
    const headers = { Authorization: 'Bearer ' + await get_token(given.key, fetch_impl, Date.now()) };

    const before = await ask(fetch_impl, STORE + name + ':fetchStatus', { headers });
    const live = version_in(before.publishedItemRevisionStatus);
    if (live !== '' && compare_versions(live, version) >= 0) {
        return 'The store already has ' + live + '.';
    }
    const waiting = before.submittedItemRevisionStatus;
    if (waiting && waiting.state === 'PENDING_REVIEW') {
        if (version_in(waiting) === version) {
            return version + ' is already waiting for review.';
        }
        throw new Error(version_in(waiting) + ' is still waiting for review. Wait for Google, or cancel it in the developer dashboard, and run this again.');
    }

    let state = (await ask(fetch_impl, STORE + 'upload/' + name + ':upload', { method: 'POST', headers: { ...headers, 'Content-Type': 'application/zip' }, body: given.zip })).uploadState;
    for (let i = 0; i < MOST_TRIES && state === 'IN_PROGRESS'; i++) {
        await new Promise(function (resolve) { setTimeout(resolve, given.pause_ms === undefined ? 4000 : given.pause_ms); });
        state = (await ask(fetch_impl, STORE + name + ':fetchStatus', { headers })).lastAsyncUploadState;
    }
    if (state !== 'SUCCEEDED') {
        throw new Error('The upload did not finish: ' + state + '. Nothing was sent for review.');
    }
    const result = await ask(fetch_impl, STORE + name + ':publish', { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: '{}' });
    return version + ' was uploaded. The store says: ' + result.state + '.';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const { CWS_KEY, CWS_PUBLISHER, CWS_ITEM } = process.env;
    if (process.argv.length !== 3 || !CWS_KEY || !CWS_PUBLISHER || !CWS_ITEM) {
        throw new Error('Usage: node tools/store-upload.mjs <moss.zip>, with CWS_KEY, CWS_PUBLISHER and CWS_ITEM set');
    }
    let key = null;
    try {
        key = JSON.parse(CWS_KEY);
    } catch (error) {
        throw new Error('CWS_KEY is not the JSON key file of a service account.'); // never show what it was
    }
    console.log(await upload({ zip: await readFile(process.argv[2]), key, publisher: CWS_PUBLISHER, item: CWS_ITEM }));
}
