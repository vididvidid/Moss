'use strict';
/*
 * The reading preset: larger text in the article of one website, and nothing else. Every value is
 * checked before anything is made from it.
 *
 * struct preset { version: 1; host: string; size: 18 | 22 | 26; }
 */
import { one_host } from './one_host.js';

export const SIZES = [18, 22, 26];
const FIELDS = ['version', 'host', 'size'];

/*
 * check_reading(given) -> a struct preset with only its own fields; throws when anything is off
 */
export function check_reading(given) {
    if (!given || typeof given !== 'object' || Array.isArray(given)) {
        throw new Error('This is not a reading preset.');
    }
    for (const name of Object.keys(given)) {
        if (!FIELDS.includes(name)) {
            throw new Error('A reading preset has no "' + name + '".');
        }
    }
    if (given.version !== 1) {
        throw new Error('This reading preset is from another version of Moss.');
    }
    if (!SIZES.includes(given.size)) {
        throw new Error('Choose ' + SIZES.join(', ') + ' for the text size.');
    }
    const { host, problem } = one_host(typeof given.host === 'string' ? given.host : '');
    if (problem !== '') {
        throw new Error(problem);
    }
    return { version: 1, host, size: given.size };
}
