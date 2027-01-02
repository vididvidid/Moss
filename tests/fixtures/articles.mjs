'use strict';
/*
 * Made-up pages for the reading preset. One layout is supported: a single article straight inside
 * <main>, with a main heading and three paragraphs or more. Everything else has to stay as it is.
 * Used by tools/site-smoke.mjs and tools/reading-smoke.mjs.
 */

const HEAD = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Lesson</title><style>' +
    'body{margin:0;font:16px/1.5 sans-serif}header{padding:12px;font-size:20px}main{max-width:700px;padding:12px}img{display:block;width:100%;height:80px}' +
    '</style></head><body><header id="top">The Daily Lesson <input id="search" value="kept"></header>';
const PICTURE = '<img alt="" src="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 700 80%22%3E%3Crect width=%22700%22 height=%2280%22 fill=%22teal%22/%3E%3C/svg%3E">';
const TEXT = '<p>Water boils at a lower temperature on a high mountain.</p><p>The air presses less there, so the bubbles form sooner.</p>' +
    '<p>Averyveryverylongwordwithoutanyspaceinitthatstillhastofitonanarrowscreen wraps too.</p>';

export const ARTICLE = '<article><h1>Why water boils</h1>' + PICTURE + TEXT + '</article>';

// What is not supported, and why it looks close enough to be mistaken for an article.
export const OTHERS = {
    account: '<article><h1>Your account</h1><p>Your plan ends on Friday.</p><p>Renew it below.</p><p>Or write to us.</p><form><input id="card" value="typed"><button>Renew</button></form></article>',
    notice: '<article><h1>Please note</h1><p>We changed our rules.</p></article>',
    alert: '<article><h1>Payment failed</h1><p>One.</p><p>Two.</p><p role="alert">Three.</p></article>',
    two: '<article><h1>First</h1>' + TEXT + '</article><article><h1>Second</h1>' + TEXT + '</article>',
    nested: '<div>' + ARTICLE + '</div>',
};

/*
 * page_with(body) -> a whole page with this in <main>
 */
export function page_with(body) {
    return HEAD + '<main>' + body + '</main></body></html>';
}
