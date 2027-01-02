'use strict';
/*
 * The live preview: the real website in its tab, with this page beside it in Chrome's side
 * panel. After every change the website is loaded again, and Moss says in plain words whether the
 * extension works there. What goes wrong can be given to the AI with one press.
 */
import { site_address } from '../lib/ai-site.js';
import { ai_report, find_parts, page_parts, verdict } from '../lib/live_check.js';
import { parse_meta, url_matches } from '../lib/meta.js';
import * as store from '../lib/store.js';
import { $ } from '../workspace/common.js';
import { show_beside } from './side_panel.js';
import { matching_tab, tab_site } from './site_layout.js';

const DEFAULT_PANEL = 'src/sidepanel/sidepanel.html';
const ADDRESS = /^https?:/;
const MOST_UNDO = 10;
const MOST_FIXES = 2;      // after this many fixes that did not help, asking again rarely does

// What people see, and how that is put to the AI. They can add to it before it is sent.
const SEEN = [
    { label: 'Nothing changed', ask: 'I see no change on the page. Make it work.' },
    { label: 'The wrong part changed', ask: 'It changes the wrong part of the page. What should change is ' },
    { label: 'The page looks broken', ask: 'The page looks broken with this extension. Keep what it does, but leave the rest of the page as it was.' },
    { label: 'Something else', ask: '' },
];

/*
 * pause(time) -> resolves after that many milliseconds
 */
function pause(time) {
    return new Promise(function (resolve) { setTimeout(resolve, time); });
}

/*
 * find_tab(code, address) -> an open tab where the extension runs, the newest first, or a new one
 */
async function find_tab(code, address) {
    const tab = await matching_tab(code);
    return tab === null ? chrome.tabs.create({ url: address || 'https://example.com/', active: false }) : tab;
}

/*
 * open_beside(id, code, address) — show the website with this extension's panel next to it.
 * Call it from a press: Chrome opens the panel only then.
 */
export async function open_beside(id, code, address) {
    const tab = await find_tab(code, address);
    if (chrome.sidePanel && chrome.sidePanel.open) {
        await show_beside(tab, 'script.html?id=' + encodeURIComponent(id));
    }
    await chrome.tabs.update(tab.id, { active: true });
    await chrome.windows.update(tab.windowId, { focused: true });
}

/*
 * install_beside(host) -> { changed(before), edited(), again(always), report(), tab() } and the first
 * look at the website
 * struct host {
 *     id: string;  tab_id: number;
 *     code: () -> string;                 the code in the editor
 *     use_code: (code) -> Promise;        put code in the editor and save it
 *     ask: (text, send) -> void;          write a request for the AI, and send it when send is true
 *     told: (kind, text) -> void;         what the line under the title says now
 * }
 */
export function install_beside(host) {
    let outcome = null;
    let on = true;
    let turn = 0;
    let loading = false;
    let own_load = false;  // the website is loading because this page asked for it
    let arriving = false;  // it is loading because the person went somewhere
    let stale = false;     // the code changed after the last look
    let seen_error = 0;
    let load_began = 0;
    let fixes = 0;
    let good = '';         // the newest code that worked here

    /*
     * say(kind, text) — the line under the title; kind is 'busy', 'edited' or a verdict's kind
     */
    function say(kind, text) {
        $('live').dataset.kind = kind;
        $('live-say').textContent = text;
        $('live-fix').hidden = !['error', 'missing', 'silent'].includes(kind);
        $('live-ask').hidden = kind !== 'ok' || !on;
        $('live-go').hidden = true;
        $('live-commands').hidden = true;
        $('live-fix').classList.add('primary');
        const facts = kind === 'busy' || outcome === null ? '' : ai_report(outcome);
        $('live-details').hidden = facts === '';
        $('live-facts').textContent = facts.split('\n').slice(1).join('\n');
        host.told(kind, text);
    }

    /*
     * offer(text, label, action) — a problem that one press solves, without the AI
     */
    function offer(text, label, action) {
        say('stop', text);
        $('live-go').hidden = false;
        $('live-go').textContent = label;
        $('live-go').onclick = action;
    }

    /*
     * weigh(result) — remember code that works. When fixes keep failing, offer a way out instead
     * of one more try.
     */
    function weigh(result) {
        if (result.kind === 'ok') {
            good = host.code();
            fixes = 0;
            void store.keep_worked(host.id, good);
        } else if (fixes >= MOST_FIXES && good !== '' && good !== host.code()) {
            offer(result.text + ' ' + fixes + ' fixes did not help.', 'Go back to the version that worked', async function () {
                const before = host.code();
                await host.use_code(good);
                await changed(before);
            });
            $('live-fix').hidden = false;
            $('live-fix').classList.remove('primary'); // going back is the better bet now
        } else if (fixes >= MOST_FIXES) {
            $('live-say').textContent = result.text + ' ' + fixes + ' fixes did not help. Say in other words what should happen.';
            $('live-ask').hidden = false;
        }
    }

    /*
     * show_compare() — mark which of the two looks is on the website now
     */
    function show_compare() {
        for (const button of $('live-compare').querySelectorAll('button')) {
            button.setAttribute('aria-pressed', String((button.dataset.on === 'true') === on));
        }
    }

    /*
     * loaded(tab_id) -> true once the tab has finished loading, false after 20 seconds
     */
    async function loaded(tab_id) {
        for (let i = 0; i < 100; i++) {
            if ((await chrome.tabs.get(tab_id)).status === 'complete') {
                return true;
            }
            await pause(200);
        }
        return false;
    }

    /*
     * errors_since(time) -> error texts of this extension on this tab
     */
    async function errors_since(time) {
        const list = ((await chrome.storage.session.get('script_errors')).script_errors || {})[host.id] || [];
        const out = [];
        for (const error of list) {
            if (error.at >= time && (error.tab_id === undefined || error.tab_id === host.tab_id)) {
                out.push(error.message);
            }
        }
        return out;
    }

    /*
     * started_since(time) -> whether the extension said it started on this tab
     */
    async function started_since(time) {
        const ran = (await chrome.storage.session.get('live_ran')).live_ran;
        return ran !== undefined && ran.id === host.id && ran.tab_id === host.tab_id && ran.at >= time;
    }

    /*
     * blocked(tab) -> true when something other than the code is in the way, which is then shown
     */
    async function blocked(tab) {
        const status = (await chrome.runtime.sendMessage({ type: 'status' })).value;
        if (!status.user_scripts) {
            offer('Chrome needs your permission first. Turn on Allow User Scripts for Moss.', 'Open that page', function () {
                chrome.tabs.create({ url: 'chrome://extensions/?id=' + chrome.runtime.id });
            });
            return true;
        }
        if ((await chrome.storage.local.get('moss_enabled')).moss_enabled === false) {
            offer('All extensions are paused.', 'Switch Moss on', async function () {
                await chrome.storage.local.set({ moss_enabled: true });
                await look(true);
            });
            return true;
        }
        const not_built = status.sync_status && status.sync_status.errors ? status.sync_status.errors[host.id] : undefined;
        if (not_built) {
            outcome = { started: false, errors: [not_built], looked_for: 0, missing: [], kept: [], unsure: [], host: new URL(tab.url).host };
            say('error', verdict(outcome).text);
            return true;
        }
        if (!url_matches(parse_meta(host.code()).meta, tab.url)) {
            const text = 'This extension is for another website.';
            const address = site_address(host.code());
            if (address) {
                offer(text, 'Open ' + new URL(address).host, function () { void chrome.tabs.update(host.tab_id, { url: address }); });
            } else {
                say('stop', text + ' Go to it in this tab.');
            }
            return true;
        }
        if (!(await store.load_scripts())[host.id].enabled) {
            offer('This extension is switched off.', 'Switch it on', async function () {
                await store.patch_script(host.id, { enabled: true });
                await look(true);
            });
            return true;
        }
        return false;
    }

    /*
     * show_commands() — what the extension put in the toolbar popup, ready to press here
     */
    async function show_commands() {
        const reply = await chrome.runtime.sendMessage({ type: 'menu.list', tab_id: host.tab_id });
        const place = $('live-commands');
        place.replaceChildren();
        for (const command of reply && reply.ok ? reply.value : []) {
            if (command.script_id === host.id) {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'btn';
                button.textContent = command.caption;
                button.addEventListener('click', function () {
                    void chrome.runtime.sendMessage({ type: 'menu.run', conn: command.conn, id: command.id });
                });
                place.append(button);
            }
        }
        place.hidden = place.childElementCount === 0;
    }

    /*
     * look(reload) — load the website again when asked, watch the extension there and say how it went
     */
    async function look(reload) {
        turn++;
        const mine = turn;
        if (reload) {
            load_began = Date.now();
        }
        const since = load_began;
        outcome = null;
        loading = true;
        stale = false;
        show_compare();
        say('busy', 'Loading the website…');
        try {
            if (reload) {
                await chrome.runtime.sendMessage({ type: 'sync.wait' });
                if (mine !== turn) {
                    return;
                }
                own_load = true;
                await chrome.tabs.reload(host.tab_id);
                await pause(150); // the tab still says "complete" for a moment
            }
            await loaded(host.tab_id);
            if (mine === turn) {
                own_load = false;
            }
            const tab = await chrome.tabs.get(host.tab_id);
            if (mine !== turn) {
                return;
            }
            if (!ADDRESS.test(tab.url || '')) {
                say('stop', 'Open the website in this tab.');
                return;
            }
            if (!on) {
                say('off', 'This is the website without your extension. It is switched off while you compare.');
                return;
            }
            if (await blocked(tab)) {
                return;
            }
            say('busy', 'Checking how it went…');
            let started = false;
            for (let i = 0; i < 20 && !started; i++) {
                started = await started_since(since);
                await pause(150);
            }
            await pause(900); // parts of the page and mistakes can both arrive a little later
            const parts = page_parts(host.code());
            const [found] = await chrome.scripting.executeScript({ target: { tabId: host.tab_id }, func: find_parts, args: [parts.selectors, parts.styles, parts.made, parts.sure] });
            const errors = await errors_since(since);
            if (mine !== turn) {
                return;
            }
            outcome = { started, errors, ...found.result, host: new URL(tab.url).host };
            const result = verdict(outcome);
            say(result.kind, result.text);
            weigh(result);
            await show_commands();
        } catch (error) {
            if (mine === turn) {
                say('stop', 'The website could not be checked. ' + error.message);
            }
        } finally {
            if (mine === turn) {
                own_load = false;
                loading = false;
                seen_error = Date.now();
            }
        }
    }

    /*
     * set_on(next) — the website with the extension, or without it
     */
    async function set_on(next) {
        on = next;
        show_compare();
        await chrome.storage.session.set({ live_off: on ? '' : host.id }); // back on when the panel closes
        await store.patch_script(host.id, { enabled: on });
        await look(true);
    }

    /*
     * undo_list() -> earlier versions of the code from this browser session, oldest first
     */
    async function undo_list() {
        const key = 'live_undo:' + host.id;
        return (await chrome.storage.session.get(key))[key] || [];
    }

    /*
     * keep_undo(list) — remember these versions, and offer undo when there are any
     */
    async function keep_undo(list) {
        await chrome.storage.session.set({ ['live_undo:' + host.id]: list.slice(-MOST_UNDO) });
        $('live-undo').hidden = list.length === 0;
    }

    /*
     * changed(before) — the code was replaced: keep the old one and show the new one
     */
    async function changed(before) {
        await keep_undo((await undo_list()).concat([before]));
        on = true;
        window.scrollTo({ top: 0 });
        $('live').scrollIntoView({ block: 'start' });
        await chrome.storage.session.set({ live_off: '' });
        await store.patch_script(host.id, { enabled: true });
        await look(true);
    }

    /*
     * edited() — what was seen before says nothing about the code as it is now
     */
    function edited() {
        turn++;
        own_load = false;
        loading = false;
        stale = true;
        outcome = null;
        if (on) {
            say('edited', 'You changed it. Save it to see it on the website.');
        }
    }

    /*
     * again(always) — look once more when the last look is out of date, or always
     */
    async function again(always) {
        if (stale || always) {
            await look(true);
        }
    }

    /*
     * moved_on(tab_id, change) — the person went to another page, or loaded this one again. What was
     * said about the page before goes away at once, and a look that is still running does not count.
     */
    function moved_on(tab_id, change) {
        if (tab_id !== host.tab_id || own_load) {
            return;
        }
        if (change.status === 'loading') {
            load_began = Date.now();
            arriving = true;
            if (!stale) {
                turn++;
                outcome = null;
                say('busy', 'Loading the website…');
            }
        } else if (change.status === 'complete' && arriving) {
            arriving = false;
            if (!stale) {
                void look(false);
            }
        } else if (change.url !== undefined && !arriving && !stale) {
            void look(false); // the website went to another of its pages without loading
        }
    }

    /*
     * late_error(changes, area) — a mistake can come later, for example when a button is pressed
     */
    async function late_error(changes, area) {
        if (area !== 'session' || !changes.script_errors || loading || !on || outcome === null) {
            return;
        }
        const errors = await errors_since(seen_error);
        if (errors.length > 0 && outcome !== null) {
            outcome.errors = errors;
            say('error', verdict(outcome).text);
        }
    }

    for (const item of SEEN) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn';
        button.textContent = item.label;
        button.addEventListener('click', function () { host.ask(item.ask, false); });
        $('live-seen').append(button);
    }
    $('live-good').addEventListener('click', function () {
        $('live-ask').hidden = true;
        $('live-say').textContent = 'Great. It stays on. You can close this panel.';
    });
    $('live-fix').addEventListener('click', function () {
        fixes++;
        host.ask('It does not work on this page. Fix it.', true);
    });
    $('live-undo').addEventListener('click', async function () {
        const list = await undo_list();
        const before = list.pop();
        if (before !== undefined) {
            await host.use_code(before);
            await keep_undo(list);
            await look(true);
        }
    });
    $('live-compare').addEventListener('click', function (event) {
        const button = event.target.closest('button');
        if (button !== null && (button.dataset.on === 'true') !== on) {
            void set_on(button.dataset.on === 'true');
        }
    });
    $('live-studio').addEventListener('click', async function () {
        await chrome.sidePanel.setOptions({ tabId: host.tab_id, path: DEFAULT_PANEL, enabled: true });
        await chrome.tabs.create({ url: 'src/studio/script.html?id=' + encodeURIComponent(host.id) });
        window.close();
    });
    chrome.storage.onChanged.addListener(late_error);
    chrome.tabs.onUpdated.addListener(moved_on);

    /*
     * begin() — have Moss build this extension so that it reports back, then look
     */
    async function begin() {
        chrome.runtime.connect({ name: 'moss-live' });
        await chrome.storage.session.set({ live_script: host.id });
        $('live-undo').hidden = (await undo_list()).length === 0;
        await look(true);
    }
    void begin();
    return {
        changed, edited, again,
        report: function () { return outcome === null ? '' : ai_report(outcome); },
        tab: function () { return tab_site(host.tab_id); },
    };
}
