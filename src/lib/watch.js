'use strict';
/*
 * On each of Moss's own pages: tells the service worker about errors of Moss, and, only when
 * the person said yes, how long the page was in use and which main buttons were pressed.
 * Never part of an exported extension.
 */
import { insights_on, problem_from } from './insights.js';

const IDLE_MS = 60e3;       // nobody is there after this long without a key or the mouse
const FLUSH_SECONDS = 20;

// A press on one of these counts as an action.
const PRESSED = [
    ['[data-go=site]', 'new_site'], ['[data-go=tool]', 'new_tool'], ['[data-go=describe]', 'new_describe'],
    ['#ai-build, #new-describe button', 'ai_asked'], ['#ai-accept', 'ai_accepted'],
    ['#run-in-moss, #use', 'used'], ['.btn#export, #download-zip, #ex-download', 'exported'], ['#im-go', 'imported'],
];

/*
 * screen_name() -> which of SCREENS this page shows now
 */
function screen_name() {
    if (location.pathname.includes('/dashboard/')) {
        const name = location.hash.slice(1).split('/')[0];
        return ['discover', 'settings', 'guide'].includes(name) ? name : 'home';
    }
    if (location.pathname.includes('/popup/')) {
        return 'popup';
    }
    return location.pathname.endsWith('/script.html') ? 'code' : location.pathname.endsWith('/live.html') ? 'live' : 'studio';
}

/*
 * tell(msg) — to the service worker; a missing answer does not matter
 */
function tell(msg) {
    chrome.runtime.sendMessage(msg).catch(function () {});
}

/*
 * install_watch() — start; call it once, first thing on a page
 */
export function install_watch() {
    let on = false;
    let part = { seconds: {}, actions: {} };
    let waiting = 0;
    let active_at = Date.now();

    /*
     * report(error) — an error nothing caught
     */
    function report(error) {
        const problem = problem_from(error, chrome.runtime.getManifest().version);
        if (problem !== null) {
            tell({ type: 'moss.problem', problem });
        }
    }

    /*
     * flush() — hand over what was counted
     */
    function flush() {
        if (on && waiting > 0) {
            tell({ type: 'moss.use', part });
        }
        part = { seconds: {}, actions: {} };
        waiting = 0;
    }

    window.addEventListener('error', function (event) { report(event.error); });
    window.addEventListener('unhandledrejection', function (event) { report(event.reason); });
    chrome.storage.local.get('settings').then(function (got) { on = insights_on(got.settings || {}); });
    chrome.storage.onChanged.addListener(function (changes, area) {
        if (area === 'local' && changes.settings) {
            on = insights_on(changes.settings.newValue || {});
        }
    });
    for (const type of ['pointermove', 'pointerdown', 'keydown', 'wheel']) {
        window.addEventListener(type, function () { active_at = Date.now(); }, { passive: true, capture: true });
    }
    document.addEventListener('click', function (event) {
        for (const [selector, action] of PRESSED) {
            if (on && event.target instanceof Element && event.target.closest(selector)) {
                part.actions[action] = (part.actions[action] || 0) + 1;
                waiting++;
            }
        }
    }, true);
    document.addEventListener('visibilitychange', flush);
    window.addEventListener('pagehide', flush);
    setInterval(function () {
        if (!on || document.visibilityState !== 'visible' || !document.hasFocus() || Date.now() - active_at > IDLE_MS) {
            return;
        }
        const name = screen_name();
        part.seconds[name] = (part.seconds[name] || 0) + 1;
        waiting++;
        if (waiting >= FLUSH_SECONDS) {
            flush();
        }
    }, 1000);
}
