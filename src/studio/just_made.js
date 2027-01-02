'use strict';
/*
 * What was just made from the New screen, so that Back can lead there again. sessionStorage keeps it
 * for this tab or side panel only, and forgets it when that closes.
 *
 * struct made { id: string; code: string; empty: boolean; }  empty: nothing in it is the person's yet
 */
const MADE_KEY = 'moss_just_made';

/*
 * remember_made(id, code, empty) — this extension was made from the New screen
 */
export function remember_made(id, code, empty) {
    sessionStorage.setItem(MADE_KEY, JSON.stringify({ id, code, empty }));
}

/*
 * made_here(id) -> the struct made when this extension was just made, otherwise null
 */
export function made_here(id) {
    const made = JSON.parse(sessionStorage.getItem(MADE_KEY) || 'null');
    return made !== null && made.id === id ? made : null;
}

/*
 * forget_made() — the person decided about it
 */
export function forget_made() {
    sessionStorage.removeItem(MADE_KEY);
}
