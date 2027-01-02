'use strict';
/*
 * Ways in which a problem page can write the same sample, for tools/print-smoke.mjs. What people see
 * on the page has to be on the paper too. joins: what version 2.1 of the script printed instead.
 */
export const SAMPLES = [
    { name: 'line-break element', html: '2<br>3', text: '2\n3', joins: '23' },
    { name: 'plain new line', html: '2\n3', text: '2\n3', joins: '' },
    { name: 'a block for each line', html: '<div class="test-example-line">2</div><div class="test-example-line">3</div>', text: '2\n3', joins: '23' },
    { name: 'inline parts and a line break', html: '<span>2</span><br><span>3</span>', text: '2\n3', joins: '23' },
    { name: 'a space', html: '2 3', text: '2 3', joins: '' },
    { name: 'an empty line between', html: '2\n\n3', text: '2\n\n3', joins: '' },
    { name: 'an empty block between', html: '<div>2</div><div><br></div><div>3</div>', text: '2\n\n3', joins: '23' },
    { name: 'spaces at the start and inside', html: '  2   3<br> 4', text: '  2   3\n 4', joins: '  2   3 4' },
    { name: 'signs that mean something in HTML', html: 'a &lt; b &amp; c<br>d', text: 'a < b & c\nd', joins: 'a < b & cd' },
];

/*
 * problem_page(count) -> the HTML of a page with that many problems, each with every sample
 */
export function problem_page(count) {
    let out = '<!doctype html><meta charset="utf-8"><title>Problem</title><style>pre { line-height: 20px; }</style><body>';
    for (let i = 1; i <= count; i++) {
        out += '<div class="problem-statement"><div class="header"><div class="title">Problem ' + i + '</div></div><p>Example statement</p><div class="sample-tests"><div class="section-title">Examples</div>';
        for (const { html } of SAMPLES) {
            out += '<div class="sample-test"><div class="input"><div class="title">Input</div><pre>' + html + '</pre></div><div class="output"><div class="title">Output</div><pre>' + html + '</pre></div></div>';
        }
        out += '</div></div>';
    }
    return out + '</body>';
}
