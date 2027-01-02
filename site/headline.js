'use strict';
/*
 * Two headlines to compare one day. It is switched off and no page loads this file, so every visitor
 * sees the headline in index.html. The rules are in docs/verification/headline-experiment.md.
 */

export const EXPERIMENT = Object.freeze({
    on: false,
    id: 'headline-1',
    headlines: Object.freeze(['Turn page changes into a Chrome extension', 'Make article text larger without zooming the page']),
});

/*
 * group_of(visit, experiment) -> 0 for the headline that is there now, 1 for the other one. The same
 * visit always gets the same answer. An experiment that is off gives everybody 0.
 */
export function group_of(visit, experiment = EXPERIMENT) {
    if (!experiment.on) {
        return 0;
    }
    let sum = 2166136261;
    for (const sign of experiment.id + ' ' + visit) {
        sum = Math.imul(sum ^ sign.codePointAt(0), 16777619) >>> 0;
    }
    // The lowest bit of this sum follows the last letter too closely, so the bits are mixed first.
    sum = Math.imul(sum ^ (sum >>> 15), 2246822507) >>> 0;
    sum = Math.imul(sum ^ (sum >>> 13), 3266489909) >>> 0;
    return (sum ^ (sum >>> 16)) & 1;
}

/*
 * page_for(html, group, experiment) -> the page with that headline and nothing else changed
 */
export function page_for(html, group, experiment = EXPERIMENT) {
    const before = '<h1>' + experiment.headlines[0] + '</h1>';
    if (html.split(before).length !== 2) {
        throw new Error('The headline is not in the page exactly once.');
    }
    return html.replace(before, '<h1>' + experiment.headlines[group] + '</h1>');
}
