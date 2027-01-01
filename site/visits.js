'use strict';
/*
 * Counts which parts of this website are seen and used, and where people stop. No cookies and
 * nothing kept in the browser: the random number lasts until the page is closed. What people
 * type is never sent. Browsers that ask not to be tracked send nothing.
 *
 * site_open     device, browser, from (the website with the link), campaign (?utm_source=)
 * site_section  section, step: a part of the page was on screen for a second
 * site_action   action: a button was used
 * site_leave    last_section, last_action, furthest, seconds, actions, leave: the page was hidden
 *               or closed. Someone can come back, so the one with the highest "leave" counts.
 */
import { TARGET } from './lib/insights_target.js';

const SECTIONS = ['top', 'wish', 'ideas', 'about', 'home', 'trust', 'install', 'questions', 'code', 'end'];
const NAMES = [
    ['#power', 'try_switch'], ['#export button', 'try_download'], ['#download', 'get_moss'], ['#copy', 'copy_address'], ['#send', 'send_to_computer'], ['#next', 'make_more'], ['#yours', 'yours'],
    ['.button[href="#install"]', 'go_to_install'], ['a[href*="github.com"]', 'github_link'], ['nav a', 'menu'],
];
const on = location.hostname === 'vididvidid.github.io' && !navigator.webdriver &&
    !navigator.globalPrivacyControl && navigator.doNotTrack !== '1' && TARGET.key !== '';
const visit = crypto.randomUUID();
const started = Date.now();
const state = { section: 'top', action: 'none', furthest: 0, actions: 0, leave: 0, sent: '' };
const seen = new Set();

/*
 * send(event, details) -> post one event; it still arrives while the page is closing
 */
function send(event, details) {
    if (!on) {
        return;
    }
    const properties = { ...details, $process_person_profile: false, $geoip_disable: true };
    const body = JSON.stringify({ api_key: TARGET.key, batch: [{ event, distinct_id: visit, timestamp: new Date().toISOString(), properties }] });
    fetch(TARGET.address, { method: 'POST', body, keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer' }).catch(function () {});
}

/*
 * note(action) -> a button was used
 */
function note(action) {
    state.action = action;
    state.actions++;
    send('site_action', { action, section: state.section });
}

/*
 * name_of(target) -> a fixed name for what was pressed, or '' when it is not counted
 */
function name_of(target) {
    const change = target.closest('#changes button');
    if (change) {
        return 'try_' + change.dataset.change;
    }
    const wish = target.closest('#wishes button');
    if (wish) {
        return 'wish_' + wish.dataset.wish;
    }
    const question = target.closest('summary');
    if (question) {
        return 'question: ' + question.textContent;
    }
    for (const [selector, name] of NAMES) {
        const found = target.closest(selector);
        if (found && !found.disabled) {
            return name;
        }
    }
    return '';
}

/*
 * device() -> phone, tablet or computer, by the width of the window
 */
function device() {
    return innerWidth < 600 ? 'phone' : innerWidth < 1000 ? 'tablet' : 'computer';
}

/*
 * browser() -> the family of the browser
 */
function browser() {
    for (const [mark, name] of [['Edg/', 'Edge'], ['OPR/', 'Opera'], ['Firefox/', 'Firefox'], ['Chrome/', 'Chrome'], ['Safari/', 'Safari']]) {
        if (navigator.userAgent.includes(mark)) {
            return name;
        }
    }
    return 'other';
}

/*
 * leave() -> where the visitor was when the page went out of sight
 */
function leave() {
    const now = state.section + ' ' + state.action + ' ' + state.actions;
    if (now === state.sent) {
        return; // nothing happened since the last one
    }
    state.sent = now;
    state.leave++;
    send('site_leave', {
        last_section: state.section, last_action: state.action, furthest: SECTIONS[state.furthest],
        seconds: Math.round((Date.now() - started) / 1000), actions: state.actions, leave: state.leave,
    });
}

send('site_open', {
    device: device(), browser: browser(),
    from: document.referrer === '' ? 'direct' : new URL(document.referrer).hostname,
    campaign: (new URLSearchParams(location.search).get('utm_source') || 'none').slice(0, 40),
});

const waiting = new Map();
// A part counts once it has crossed the middle of the window for a second.
const watcher = new IntersectionObserver(function (entries) {
    for (const entry of entries) {
        const section = entry.target.dataset.part;
        clearTimeout(waiting.get(section));
        if (!entry.isIntersecting) {
            continue;
        }
        waiting.set(section, setTimeout(function () {
            state.section = section;
            state.furthest = Math.max(state.furthest, SECTIONS.indexOf(section));
            if (!seen.has(section)) {
                seen.add(section);
                send('site_section', { section, step: SECTIONS.indexOf(section) + 1 });
            }
        }, 1000));
    }
}, { rootMargin: '-50% 0px -50% 0px' });
for (const part of document.querySelectorAll('[data-part]')) {
    watcher.observe(part);
}

document.addEventListener('click', function (event) {
    const name = event.target instanceof Element ? name_of(event.target) : '';
    if (name !== '') {
        note(name);
    }
}, { capture: true });
document.querySelector('#browsers').addEventListener('change', function (event) {
    note('browser: ' + event.target.parentElement.textContent);
});
document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') {
        leave();
    }
});
addEventListener('pagehide', leave);
