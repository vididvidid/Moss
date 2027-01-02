'use strict';
/*
 * Six addresses that show where an extension made on the website runs, when someone typed
 * "www.reader.test". Used by tools/site-smoke.mjs and tests/site.test.js.
 *
 * before: what the generator did until version 0.2.4, which dropped "www" and wrote
 *   "*://*.reader.test/*". It is kept to show the difference, not as something to aim for.
 * wanted: only the secure website that was typed. Chrome's patterns without a port fit any port.
 */
export const TYPED = 'www.reader.test';
export const OLD_MATCH = '*://*.reader.test/*';
export const ADDRESSES = [
    { url: 'https://www.reader.test/', before: true, wanted: true },
    { url: 'https://www.reader.test:8443/', before: true, wanted: true },
    { url: 'https://reader.test/', before: true, wanted: false },
    { url: 'https://news.reader.test/', before: true, wanted: false },
    { url: 'http://www.reader.test/', before: true, wanted: false },
    { url: 'https://outsider.test/', before: false, wanted: false },
];
