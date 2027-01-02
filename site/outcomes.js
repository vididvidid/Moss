'use strict';
/*
 * What really came of something a visitor did, as one of a few fixed words. It stays in this page:
 * nothing sends it, and site/visits.js does not listen. Tests listen to it with a local spy. To send
 * any of these, PRIVACY.md has to change first (docs/verification/website-counting.md).
 */

export const OUTCOMES = [
    'change_shown',      // the sample looks different now
    'choice_invalid',    // the website that was typed cannot be used
    'review_shown',      // the exact access is on the screen; no file exists yet
    'review_canceled',
    'files_created',     // a zip was handed to the browser. That does not mean it was installed
    'files_failed',
    'link_shared',       // the share sheet said it is done. That does not mean it was opened
    'link_copied',
    'share_canceled',
    'share_failed',
];

/*
 * tell(outcome) — let this page know; throws for a word that is not on the list, so that no
 * address or text can slip in
 */
export function tell(outcome) {
    if (!OUTCOMES.includes(outcome)) {
        throw new Error('Not a known outcome.');
    }
    document.dispatchEvent(new CustomEvent('moss-outcome', { detail: outcome }));
}
