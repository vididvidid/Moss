'use strict';
/*
 * Examples that somebody looks after. A record says what one is for and who answers for it. Without
 * every fact below an example is not listed, and a review counts only for the exact code it was for.
 *
 * struct example_record {
 *     version: 1;
 *     name, purpose, author, license, action, restore, release, maintainer: string;
 *     scope: [string];       the only match patterns it may have; never every website
 *     code, sha256: string;  the file next to the record, and the SHA-256 of it
 *     fixture: string;       how to try it without a real website
 *     adjust: string;        the one thing that is meant to be changed in a copy
 *     limits: [string];      what it does not do
 *     review_by: string;     "2027-03-01", when somebody has to look again
 *     review: null | { by, date, sha256: string };   null: nobody independent has looked yet
 * }
 */
import { parse_meta } from './meta.js';
import { sha256 } from './updater.js';

const TEXTS = ['name', 'purpose', 'author', 'license', 'action', 'restore', 'release', 'maintainer', 'code', 'fixture', 'adjust'];
const FIELDS = ['version', ...TEXTS, 'sha256', 'scope', 'limits', 'review_by', 'review'];
const DAY = /^\d{4}-\d\d-\d\d$/;
const HASH = /^[0-9a-f]{64}$/;

/*
 * filled(value) -> whether it is a text that says something
 */
function filled(value) {
    return typeof value === 'string' && value.trim() !== '' && value.length <= 400;
}

/*
 * check_record(value) -> a copy of the record; throws and names the first thing that is missing
 */
export function check_record(value) {
    if (!value || typeof value !== 'object' || value.version !== 1) {
        throw new Error('This is not a version 1 example record.');
    }
    for (const key of Object.keys(value)) {
        if (!FIELDS.includes(key)) {
            throw new Error('An example record has no field "' + key + '".');
        }
    }
    for (const key of TEXTS) {
        if (!filled(value[key])) {
            throw new Error('The example record needs "' + key + '".');
        }
    }
    for (const key of ['scope', 'limits']) {
        if (!Array.isArray(value[key]) || value[key].length === 0) {
            throw new Error('The example record needs "' + key + '".');
        }
        for (const item of value[key]) {
            if (!filled(item)) {
                throw new Error('The example record needs "' + key + '".');
            }
        }
    }
    for (const pattern of value.scope) {
        if (!/^https?:\/\/[^/*]+\//.test(pattern)) {
            throw new Error('An example runs on named websites only, not on ' + pattern + '.');
        }
    }
    if (!HASH.test(value.sha256) || !DAY.test(value.review_by)) {
        throw new Error('The example record needs "' + (HASH.test(value.sha256) ? 'review_by' : 'sha256') + '".');
    }
    const review = value.review;
    if (review !== null && (!review || !filled(review.by) || !DAY.test(review.date) || !HASH.test(review.sha256))) {
        throw new Error('A review needs "by", "date" and "sha256", or has to be null.');
    }
    return structuredClone(value);
}

/*
 * review_state(record, code, today) -> { reviewed, text }. Other code, a wider scope or a late
 * review takes the reviewed state away.
 */
export async function review_state(record, code, today) {
    const hash = await sha256(code);
    const scope = parse_meta(code).meta.match;
    if (record.review === null) {
        return { reviewed: false, text: 'Nobody independent has reviewed this yet.' };
    }
    if (hash !== record.sha256 || hash !== record.review.sha256) {
        return { reviewed: false, text: 'The code changed after the review.' };
    }
    if (JSON.stringify(scope) !== JSON.stringify(record.scope)) {
        return { reviewed: false, text: 'It runs on other websites than the review says.' };
    }
    if (today > record.review_by) {
        return { reviewed: false, text: 'The review is out of date.' };
    }
    return { reviewed: true, text: 'Reviewed by ' + record.review.by + ' on ' + record.review.date + ', version ' + record.release + '.' };
}

/*
 * copy_of(record, code, id) -> a struct script of one's own: off, without updates, and with credit.
 * It gets no access by itself, and the credit holds no address.
 */
export function copy_of(record, code, id) {
    const { name, author, license, release } = record;
    return { id, code, enabled: false, options: {}, source: null, created_at: Date.now(), copied_from: { name, author, license, release } };
}
