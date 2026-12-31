'use strict';
/*
 * What goes wrong in Moss itself, and how Moss itself is used. Runs in the service worker.
 *
 * Problems are always kept on this computer, for Settings -> About Moss.
 * Reports are sent only after the person said yes (setting "insights.on"), once a day, and
 * hold nothing but the fields below: no websites, no extensions, no code, no words from an
 * error, and nothing that links one day to the next.
 *
 * struct problem { type: string; message: string; places: string[]; version: string; at: time; count: number }
 *     places: files of Moss with line and column, nearest first. message never leaves the computer.
 * moss_problems: struct problem[]     newest first
 * moss_insights: { tried_at: time, days: { 'YYYY-MM-DD': struct day } }
 * struct day {
 *     id: string;                     random, made new every day
 *     seconds: { screen: number };    time a Moss screen was in use
 *     actions: { action: number };    how often one of ACTIONS was pressed
 *     errors: { 'TypeError at src/a.js:1:2': number };
 * }
 */
import { TARGET } from './insights_target.js';

export const PROBLEMS_KEY = 'moss_problems';
export const INSIGHTS_KEY = 'moss_insights';
export const SCREENS = ['home', 'discover', 'settings', 'guide', 'studio', 'code', 'live', 'popup'];
export const ACTIONS = ['new_site', 'new_tool', 'new_describe', 'ai_asked', 'ai_accepted', 'used', 'exported', 'imported'];
const MAX_PROBLEMS = 20;
const MAX_ERRORS = 20;    // different ones, a day
const KEEP_DAYS = 7;      // unsent days, for a computer that was offline
const HOUR = 3600e3;

let line = Promise.resolve();

/*
 * in_turn(work) -> Promise of work(); one change to storage at a time
 */
function in_turn(work) {
    const next = line.then(work);
    line = next.catch(function () {});
    return next;
}

/*
 * insights_on(settings) -> true when reports have a place to go and the person said yes
 */
export function insights_on(settings) {
    return TARGET.key !== '' && settings['insights.on'] === true;
}

/*
 * problem_from(error, version) -> struct problem, or null when Moss's own files are not involved
 */
export function problem_from(error, version) {
    const stack = error && typeof error.stack === 'string' ? error.stack : '';
    const places = [];
    for (const match of stack.matchAll(/chrome-extension:\/\/[a-z]+\/(src\/[\w./-]+\.js:\d+:\d+)/g)) {
        if (places.length < 5) {
            places.push(match[1]);
        }
    }
    if (places.length === 0) {
        return null;
    }
    const type = /^[A-Za-z]{1,40}$/.test(error.name) ? error.name : 'Error';
    return { type, message: String(error.message).slice(0, 300), places, version, at: Date.now(), count: 1 };
}

/*
 * stored(key, empty) -> what is kept under key
 */
async function stored(key, empty) {
    return (await chrome.storage.local.get(key))[key] || empty;
}

/*
 * today(now) -> 'YYYY-MM-DD' in UTC, which says nothing about where the person lives
 */
function today(now) {
    return new Date(now).toISOString().slice(0, 10);
}

/*
 * change_day(now, change) — let change(day) edit today's struct day
 */
async function change_day(now, change) {
    const kept = await stored(INSIGHTS_KEY, { tried_at: 0, days: {} });
    const name = today(now);
    kept.days[name] = kept.days[name] || { id: crypto.randomUUID(), seconds: {}, actions: {}, errors: {} };
    change(kept.days[name]);
    await chrome.storage.local.set({ [INSIGHTS_KEY]: kept });
}

/*
 * note_problem(problem, settings) — keep it here, and count it in today's report when that is on
 */
export function note_problem(problem, settings) {
    return in_turn(async function () {
        const list = await stored(PROBLEMS_KEY, []);
        const rest = [];
        let count = 1;
        for (const old of list) {
            if (old.type === problem.type && old.places[0] === problem.places[0]) {
                count += old.count;
            } else {
                rest.push(old);
            }
        }
        await chrome.storage.local.set({ [PROBLEMS_KEY]: [Object.assign({}, problem, { count })].concat(rest).slice(0, MAX_PROBLEMS) });
        if (!insights_on(settings)) {
            return;
        }
        await change_day(problem.at, function (day) {
            const key = problem.type + ' at ' + problem.places.join(' < ');
            if (day.errors[key] || Object.keys(day.errors).length < MAX_ERRORS) {
                day.errors[key] = (day.errors[key] || 0) + 1;
            }
        });
    });
}

/*
 * note_use(part, settings, now) — add { seconds: { screen: n }, actions: { action: n } } to today
 */
export async function note_use(part, settings, now) {
    if (!insights_on(settings)) {
        return;
    }
    await in_turn(function () {
        return change_day(now || Date.now(), function (day) {
            for (const [group, names, most] of [['seconds', SCREENS, 120], ['actions', ACTIONS, 20]]) {
                for (const name of names) {
                    const amount = Math.round(Number((part[group] || {})[name]) || 0);
                    if (amount > 0) {
                        day[group][name] = (day[group][name] || 0) + Math.min(amount, most);
                    }
                }
            }
        });
    });
}

/*
 * events_of(name, day, about) -> what is sent for one day; about: { version, chrome }
 */
export function events_of(name, day, about) {
    // $process_person_profile and $geoip_disable: PostHog keeps no profile and no place.
    const base = { moss: about.version, chrome: about.chrome, $process_person_profile: false, $geoip_disable: true };
    const use = Object.assign({}, base);
    for (const screen of Object.keys(day.seconds)) {
        use['seconds_' + screen] = day.seconds[screen];
    }
    for (const action of Object.keys(day.actions)) {
        use['times_' + action] = day.actions[action];
    }
    const timestamp = name + 'T12:00:00Z';
    const events = [{ event: 'moss_day', distinct_id: day.id, timestamp, properties: use }];
    for (const problem of Object.keys(day.errors)) {
        events.push({ event: 'moss_error', distinct_id: day.id, timestamp, properties: Object.assign({}, base, { problem, times: day.errors[problem] }) });
    }
    return events;
}

/*
 * send_insights({ settings, about, now, fetch_impl }) -> number of days sent. Only days that
 * are over, at most one try an hour.
 */
export async function send_insights(opts) {
    const now = opts.now || Date.now();
    if (!insights_on(opts.settings)) {
        return 0;
    }
    return in_turn(async function () {
        const kept = await stored(INSIGHTS_KEY, { tried_at: 0, days: {} });
        const names = [];
        const events = [];
        for (const name of Object.keys(kept.days)) {
            if (name >= today(now)) {
                continue;
            }
            names.push(name);
            if (name >= today(now - KEEP_DAYS * 24 * HOUR)) {
                events.push(...events_of(name, kept.days[name], opts.about));
            }
        }
        if (names.length === 0 || now - kept.tried_at < HOUR) {
            return 0;
        }
        let done = events.length === 0;
        if (!done) {
            const reply = await (opts.fetch_impl || fetch)(TARGET.address, {
                method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(10e3),
                headers: { 'content-type': 'application/json' }, body: JSON.stringify({ api_key: TARGET.key, batch: events }),
            }).catch(function () { return { ok: false }; });
            done = reply.ok;
        }
        for (const name of done ? names : []) {
            delete kept.days[name];
        }
        kept.tried_at = now;
        await chrome.storage.local.set({ [INSIGHTS_KEY]: kept });
        return done ? names.length : 0;
    });
}

/*
 * forget_insights() — the person said no: drop everything that was not sent yet
 */
export function forget_insights() {
    return in_turn(function () { return chrome.storage.local.remove(INSIGHTS_KEY); });
}
