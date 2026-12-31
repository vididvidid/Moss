'use strict';
/*
 * Helping to improve Moss: the question asked once on Home, and in Settings -> About Moss the
 * problems Moss noticed and what a report holds.
 */
import { events_of, insights_on, INSIGHTS_KEY, PROBLEMS_KEY } from '../lib/insights.js';
import { TARGET } from '../lib/insights_target.js';
import { $, app, h } from '../workspace/common.js';

const ASKED_KEY = 'insights_asked';
const ISSUES = 'https://github.com/vididvidid/Moss/issues/new';

/*
 * about_here() -> { version, chrome } as a report states them
 */
function about_here() {
    return { version: chrome.runtime.getManifest().version, chrome: Number((navigator.userAgent.match(/Chrome\/(\d+)/) || [0, 0])[1]) };
}

/*
 * ask_once(save) — the question on Home, until it is answered; save(key, value) stores a setting
 */
export async function ask_once(save) {
    // One thing at a time: not while the setup notice is up.
    if (TARGET.key === '' || !$('banner').hidden || app.settings['insights.on'] || (await chrome.storage.local.get(ASKED_KEY))[ASKED_KEY]) {
        return;
    }
    const card = $('improve');

    /*
     * answer(yes) — keep it and never ask again
     */
    async function answer(yes) {
        card.hidden = true;
        await chrome.storage.local.set({ [ASKED_KEY]: true });
        if (yes) {
            await save('insights.on', true);
        }
    }
    card.replaceChildren(
        h('span', null, h('strong', null, 'Help improve Moss? '), 'Once a day, Moss would send its maker the errors in Moss, how long you use each Moss screen, and how often you press buttons like New extension. ' +
            'Never the websites you visit, your extensions, or anything you type. ', h('a', { href: '#guide/privacy' }, 'See exactly what')),
        h('button', { class: 'btn', type: 'button', id: 'improve-no', on_click: function () { void answer(false); } }, 'No, thanks'),
        h('button', { class: 'btn', type: 'button', id: 'improve-yes', on_click: function () { void answer(true); } }, 'Yes, share'));
    card.hidden = false;
}

/*
 * issue_url(problem) -> GitHub's page for a new report, filled in. The words of the error stay
 * out: they could hold something of the person's.
 */
export function issue_url(problem) {
    const about = about_here();
    const body = 'What were you doing when it happened?\n\n\n---\nMoss ' + problem.version + ', Chrome ' + about.chrome + ', seen ' + problem.count + ' time(s)\n' +
        problem.type + '\n' + problem.places.join('\n');
    return ISSUES + '?title=' + encodeURIComponent(problem.type + ' in ' + problem.places[0]) + '&body=' + encodeURIComponent(body);
}

/*
 * problem_row(problem) -> one problem with its report link
 */
function problem_row(problem) {
    const when = new Date(problem.at).toLocaleString() + (problem.count > 1 ? ', ' + problem.count + ' times' : '');
    return h('div', { class: 'list-row' },
        h('span', { class: 'row-text' }, problem.message || problem.type, h('small', null, when + ' · ' + problem.places[0])),
        h('a', { class: 'btn', href: issue_url(problem), target: '_blank', rel: 'noopener' }, 'Report'));
}

/*
 * render_improve() — fill the "improve" part of About Moss
 */
export async function render_improve() {
    const got = await chrome.storage.local.get([PROBLEMS_KEY, INSIGHTS_KEY]);
    const box = $('moss-problems');
    if (!box) {
        return;
    }
    const problems = got[PROBLEMS_KEY] || [];
    const rows = [];
    for (const problem of problems) {
        rows.push(problem_row(problem));
    }
    if (rows.length === 0) {
        rows.push(h('div', { class: 'list-row' }, h('span', { class: 'row-text' }, 'No problems noticed in Moss')));
    } else {
        rows.push(h('button', {
            class: 'list-row action', type: 'button', id: 'problems-clear',
            on_click: async function () {
                await chrome.storage.local.remove(PROBLEMS_KEY);
                await render_improve();
            },
        }, 'Clear this list'));
    }
    const nodes = [h('div', { class: 'list-card' }, rows)];
    if (problems.length > 0) {
        nodes.push(h('p', { class: 'list-note' }, 'Report opens GitHub with the place of the error filled in. You read it and press Submit there. Reports on GitHub are public.'));
    }
    if (insights_on(app.settings)) {
        const events = [];
        const days = (got[INSIGHTS_KEY] || { days: {} }).days;
        for (const name of Object.keys(days)) {
            events.push(...events_of(name, days[name], about_here()));
        }
        nodes.push(h('details', { class: 'list-note', id: 'waiting-report' }, h('summary', null, 'See what will be sent'),
            h('pre', null, events.length > 0 ? JSON.stringify(events, null, 2) : 'Nothing yet.')));
    }
    box.replaceChildren(...nodes);
}
