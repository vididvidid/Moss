'use strict';
/*
 * Pages where a remembered part can go wrong: one section is picked for Hide, and then the page
 * changes around it. Used by tools/targets-smoke.mjs.
 *
 * struct state { name, html: string; hidden: string; late: string; }
 *   hidden: the heading that may be hidden in the end, or '' when nothing may be
 *   late:   sections that take the place of all others a little after loading, or ''
 */

const ATTRIBUTE = { id: 'id="suggestions"', class: 'class="suggestions"', place: '' };

/*
 * section(title, attribute) -> one box with a heading. Its edge is wide enough to be pressed.
 */
function section(title, attribute = '') {
    return '<section ' + attribute + ' data-title="' + title + '"><h2>' + title + '</h2><p>Some words.</p></section>';
}

/*
 * states(kind) -> the page as it was when the part was picked, then each way it can change
 */
export function states(kind) {
    const own = ATTRIBUTE[kind];
    const today = section('Today');
    const wanted = section('Suggestions', own);
    const like_it = section('New', 'class="suggestions"');
    const taken = section('Schedule', own);
    return [
        { name: 'as it was', html: today + wanted, hidden: 'Suggestions', late: '' },
        { name: 'one more before it', html: section('New') + today + wanted, hidden: 'Suggestions', late: '' },
        { name: 'another order', html: wanted + today, hidden: 'Suggestions', late: '' },
        { name: 'it is gone', html: today + section('New'), hidden: '', late: '' },
        { name: 'two fit', html: like_it + today + wanted, hidden: kind === 'id' ? 'Suggestions' : '', late: '' },
        { name: 'another part has its name', html: today + taken, hidden: '', late: '' },
        { name: 'it comes later', html: today, hidden: 'Suggestions', late: today + wanted },
        { name: 'another part takes its place later', html: today + wanted, hidden: '', late: today + taken },
    ];
}

/*
 * page_of(state) -> the whole page, with a field that someone may be typing in
 */
export function page_of(state) {
    const later = state.late === '' ? '' : '<script>setTimeout(function () { document.querySelector("#box").innerHTML = ' + JSON.stringify(state.late).replaceAll('<', '\\u003c') + '; }, 600);</script>';
    return '<!doctype html><title>Paper</title><body style="margin:0;font:18px sans-serif"><style>section{padding:30px;border:1px solid}</style>' +
        '<label>Note <input id="note"></label><a href="/other">Other page</a><main id="box">' + state.html + '</main>' + later;
}
