'use strict';

import { ask, BRIDGE_URL, chat_prompt, CONNECTIONS, list_models, load_ai, load_key, save_connection } from '../lib/ai-providers.js';
import { build_code_proposal, build_proposal, code_prompt, for_chat, parse_reply, repair_prompt, system_prompt, user_prompt } from '../lib/ai-studio.js';
import { access_items } from '../lib/studio-access.js';
import { actions_for } from '../lib/studio-actions.js';
import { BLOCKS } from '../lib/studio-blocks.js';
import { PLACES } from '../lib/studio.js';
import { make_progress } from './ai_progress.js';
import { fill_chat } from './chat_fill.js';
import { matching_tab, read_layout, site_tab } from './site_layout.js';
import { make_look } from './site_look.js';
import { site_address } from '../lib/ai-site.js';

/*
 * by_id(id) -> Studio control
 */
function by_id(id) {
    return document.getElementById(id);
}

/*
 * install_ai(host) -> wire Build with AI
 * struct host {
 *     draft: () -> project;
 *     accept: (spec) -> void;             apply a reviewed project as one undoable edit
 *     check: (code) -> Promise;           rejects when an action body has a syntax error
 *     can_change: () -> boolean;          false when the current project cannot be edited by AI
 *     project: () -> string;              ID of the open project
 *     accept_code: (code) -> Promise;     use a reviewed website extension; may resolve to a message
 *     check_site: (code) -> Promise;      rejects when its code has a syntax error
 *     code: () -> string;                 the open code extension, or null in the visual editor
 *     report: () -> string;               optional, what went wrong on the website, or ''
 *     site_seen: (tab, code) -> void;     optional, the website the request is about: { id, host } or null,
 *                                         and the code for it once there is an answer, or ''
 *     tab: () -> Promise;                 optional, { id, host } of the website next to this page
 * }
 * Returns { ask(text, send) }: write a request in the card, and send it when send is true.
 */
export function install_ai(host) {
    const settings = by_id('ai-settings');
    const provider = by_id('ai-provider');
    const review = by_id('ai-review');
    const progress = make_progress(by_id('ai-progress'));
    let state = { active: '', connections: {} };
    let running = null;
    let proposal = null;
    let pending = null;
    let layout_tab = null;
    const look = make_look(by_id('ai-review-look'));

    /*
     * say(message) -> show progress or a problem under the request
     */
    function say(message) {
        by_id('ai-status').textContent = message;
    }

    /*
     * now_doing(message) -> the next step of the scene, also said to screen readers
     */
    function now_doing(message) {
        progress.step(message);
        say(message);
    }

    /*
     * set_building(on) -> lock the request while an answer is on its way
     */
    function set_building(on) {
        by_id('ai-card').classList.toggle('is-building', on);
        by_id('ai-build').disabled = on;
        by_id('ai-request').readOnly = on;
        by_id('ai-stop').hidden = !on;
        if (!on) {
            progress.stop();
        }
    }

    /*
     * show_active() -> name the assistant that will receive the request
     */
    function show_active() {
        const entry = CONNECTIONS[state.active];
        by_id('ai-connection').textContent = entry ? entry.label : 'Connect an AI';
        by_id('ai-card').classList.toggle('is-folded', !entry);
        by_id('ai-disclosure').textContent = entry ?
            'Sends your request' + (by_id('ai-fresh').checked ? '' : host.report ? ', this extension and what went wrong' : ' and this extension') + ' to ' + entry.label + '. You review the result before it is used.' :
            'Use an API key, a terminal assistant such as Claude Code or Codex, a local model, or a chat you are signed in to.';
        by_id('ai-build').textContent = entry && entry.kind === 'chat' ? 'Open ' + entry.label + ' with this request' : 'Build';
    }

    /*
     * form_config() -> connection settings as entered in the dialog
     */
    function form_config() {
        return {
            model: by_id('ai-model').value.trim(),
            base_url: by_id('ai-url').value.trim(),
            remember: by_id('ai-remember').checked,
        };
    }

    /*
     * show_provider() -> fields that apply to the chosen connection
     */
    async function show_provider() {
        const id = provider.value;
        const entry = CONNECTIONS[id];
        const saved = state.connections[id] || {};
        const bridge = entry.kind === 'bridge';
        by_id('ai-bridge-help').hidden = !bridge;
        by_id('ai-chat-help').hidden = entry.kind !== 'chat';
        by_id('ai-key-field').hidden = entry.kind === 'chat';
        by_id('ai-model-field').hidden = entry.kind === 'chat';
        by_id('ai-url-field').hidden = !(bridge || entry.group === 'Local or custom');
        by_id('ai-remember-field').hidden = entry.kind === 'chat';
        by_id('ai-test').hidden = entry.kind === 'chat';
        by_id('ai-key-label').textContent = bridge ? 'Pairing code' : entry.keyless ? 'API key, if it needs one' : 'API key';
        by_id('ai-model-label').textContent = bridge ? 'Model (empty uses the tool\'s own default)' : 'Model';
        by_id('ai-key-link').hidden = !entry.keys;
        by_id('ai-key-link').href = entry.keys || '#';
        by_id('ai-model').value = saved.model || entry.model || '';
        by_id('ai-url').value = saved.base_url || (bridge ? BRIDGE_URL : entry.url || '');
        by_id('ai-remember').checked = saved.remember === true;
        by_id('ai-models').replaceChildren();
        by_id('ai-test-result').textContent = '';
        const key = await load_key(id);
        if (provider.value === id) {
            by_id('ai-key').value = key;
        }
    }

    /*
     * test_connection() -> contact the service without asking it to write anything
     */
    async function test_connection() {
        const id = provider.value;
        const output = by_id('ai-test-result');
        output.textContent = 'Connecting…';
        try {
            const names = await list_models(id, form_config(), by_id('ai-key').value.trim(), AbortSignal.timeout(20000));
            if (provider.value !== id) {
                return;
            }
            const list = by_id('ai-models');
            list.replaceChildren();
            for (const name of names) {
                const option = document.createElement('option');
                option.value = name;
                list.append(option);
            }
            output.textContent = names.length ? 'Connected. ' + names.length + ' models are available; pick one above.' : 'Connected.';
        } catch (error) {
            output.textContent = error.message;
        }
    }

    /*
     * folded_code(text) -> code behind one press, for those who read it
     */
    function folded_code(text) {
        const box = document.createElement('details');
        const title = document.createElement('summary');
        title.textContent = 'Show the code';
        const code = document.createElement('pre');
        code.textContent = text;
        box.append(title, code);
        return box;
    }

    /*
     * describe_logic(action) -> readable steps, or the code itself
     */
    function describe_logic(action) {
        const box = document.createElement('div');
        const title = document.createElement('h3');
        title.textContent = action.label;
        box.append(title);
        if (Array.isArray(action.blocks)) {
            const steps = document.createElement('ol');
            for (const block of action.blocks) {
                const step = document.createElement('li');
                const values = [];
                for (const field of BLOCKS[block.type].fields) {
                    values.push(block[field.key]);
                }
                step.textContent = BLOCKS[block.type].label + (values.length ? ' · ' + values.join(' · ') : '');
                steps.append(step);
            }
            box.append(steps);
        } else {
            box.append(folded_code(action.code));
        }
        return box;
    }

    /*
     * show_proposal(next) -> review dialog with purpose, places, access and logic
     */
    function show_proposal(next) {
        proposal = { ...next, project: host.project() };
        const is_code = next.code !== undefined;
        by_id('ai-review-name').textContent = is_code ? next.name : next.spec.name;
        by_id('ai-review-summary').textContent = next.summary;
        review.classList.toggle('is-wide', is_code && next.places === 'On the website itself');
        look.clear();
        const places = [];
        for (const place of is_code ? [] : next.spec.places) {
            places.push(PLACES[place]);
        }
        by_id('ai-review-places').textContent = is_code ? next.places : places.join(', ');
        const access = by_id('ai-review-access');
        access.replaceChildren();
        for (const text of is_code ? next.access : access_items(next.spec, next.built)) {
            const item = document.createElement('li');
            item.textContent = text;
            access.append(item);
        }
        const logic = by_id('ai-review-logic');
        logic.replaceChildren();
        if (is_code) {
            logic.append(folded_code(next.code));
        } else {
            for (const action of actions_for(next.spec)) {
                logic.append(describe_logic(action));
            }
        }
        review.showModal();
        review.scrollTop = 0;
        if (is_code && next.places === 'On the website itself') {
            void show_look(next.code);
        }
    }

    /*
     * show_look(code) — the website with the proposed design, before anything is used
     */
    async function show_look(code) {
        const tab = await matching_tab(code);
        await look.show({ tab_id: tab === null ? 0 : tab.id, address: site_address(code), code });
    }

    /*
     * check_reply(text, request) -> a proposal that validated, compiled and parsed
     */
    async function check_reply(text, request) {
        const reply = parse_reply(text);
        if (request.code || reply.website) {
            const site = build_code_proposal(reply, request.code);
            await host.check_site(site.code);
            return site;
        }
        const next = build_proposal(reply, request.draft, request.fresh);
        for (const action of actions_for(next.spec)) {
            try {
                await host.check(action.code);
            } catch (error) {
                throw new Error(action.label + ': ' + error.message);
            }
        }
        return next;
    }

    /*
     * ask_and_check(request, signal) -> a proposal, giving the assistant one chance to fix a mistake
     */
    async function ask_and_check(request, signal) {
        const id = state.active;
        const config = state.connections[id] || {};
        const key = await load_key(id);
        const system = system_prompt();
        const turns = [{ role: 'user', content: request.prompt }];
        const first = await ask(id, config, key, system, turns, signal);
        now_doing('Checking that it works');
        try {
            return await check_reply(first, request);
        } catch (error) {
            now_doing(CONNECTIONS[id].label + ' is fixing a mistake');
            turns.push({ role: 'assistant', content: first }, { role: 'user', content: repair_prompt(error.message) });
        }
        const second = await ask(id, config, key, system, turns, signal);
        now_doing('Checking it again');
        return check_reply(second, request);
    }

    /*
     * build() -> send the request, or hand it to a chat website
     */
    async function build() {
        const text = by_id('ai-request').value.trim();
        if (!text) {
            say('Describe what the extension should do.');
            by_id('ai-request').focus();
            return;
        }
        if (!state.active) {
            open_settings();
            return;
        }
        const code = host.code();
        const fresh = code === null && (by_id('ai-fresh').checked || !host.can_change());
        const request = { draft: host.draft(), fresh, code: code || '', prompt: code === null ? user_prompt(text, host.draft(), fresh) : code_prompt(text, code) };
        if (by_id('ai-layout').checked && layout_tab !== null) {
            say('Reading the layout of ' + layout_tab.host + '…');
            request.prompt += '\n\nPAGE LAYOUT of ' + layout_tab.host + '\n' + await read_layout(layout_tab.id);
        }
        const report = host.report ? host.report() : '';
        if (report) {
            request.prompt += '\n\n' + report;
        }
        const entry = CONNECTIONS[state.active];
        if (entry.kind === 'chat') {
            pending = request;
            const words = for_chat(chat_prompt(system_prompt(), [{ role: 'user', content: request.prompt }]));
            await navigator.clipboard.writeText(words); // in case the box cannot be filled
            by_id('ai-paste').hidden = false;
            say('Opening ' + entry.label + '…');
            const filled = await fill_chat(entry.url, words) === 'filled';
            say((filled ? 'Your request is in ' + entry.label + '. Press send there' : 'Your request is copied. In ' + entry.label + ', click the message box, press Ctrl+V (Cmd+V on a Mac) and send it') +
                '. Then press Copy on the answer and paste it here.');
            return;
        }
        running = new AbortController();
        set_building(true);
        progress.start(entry.label + ' is writing it');
        say(entry.label + ' is writing it');
        try {
            const next = await ask_and_check(request, running.signal);
            await progress.finish();
            say('');
            show_proposal(next);
        } finally {
            running = null;
            set_building(false);
        }
    }

    /*
     * offer_layout() -> when the website in the request is open in a tab, offer to show its layout
     */
    async function offer_layout() {
        const text = by_id('ai-request').value + '\n' + (host.code() || '').slice(0, 2000);
        layout_tab = host.tab ? await host.tab() : await site_tab(text);
        by_id('ai-layout-row').hidden = layout_tab === null;
        by_id('ai-layout-site').textContent = layout_tab === null ? '' : layout_tab.host;
        if (host.site_seen) {
            host.site_seen(by_id('ai-request').value.trim() === '' ? null : layout_tab);
        }
    }

    /*
     * open_settings() -> edit the connection
     */
    function open_settings() {
        provider.value = state.active || 'claude_code';
        void show_provider();
        settings.showModal();
    }

    let group = null;
    for (const [id, entry] of Object.entries(CONNECTIONS)) {
        if (!group || group.label !== entry.group) {
            group = document.createElement('optgroup');
            group.label = entry.group;
            provider.append(group);
        }
        group.append(new Option(entry.label, id));
    }
    provider.addEventListener('change', function () { void show_provider(); });
    by_id('ai-connection').addEventListener('click', open_settings);
    by_id('ai-test').addEventListener('click', function () { void test_connection(); });
    by_id('ai-fresh').addEventListener('change', show_active);
    by_id('ai-request').addEventListener('input', function () { void offer_layout(); });
    window.addEventListener('focus', function () { void offer_layout(); });
    by_id('ai-save').addEventListener('click', async function () {
        try {
            const id = provider.value;
            await save_connection(id, form_config(), by_id('ai-key').value.trim());
            state = await load_ai();
            by_id('ai-key').value = '';
            by_id('ai-paste').hidden = true;
            settings.close();
            show_active();
            say('');
        } catch (error) {
            by_id('ai-test-result').textContent = error.message;
        }
    });
    by_id('ai-build').addEventListener('click', function () {
        build().catch(function (error) { say(error.message); });
    });
    by_id('ai-stop').addEventListener('click', function () {
        if (running) {
            running.abort();
        }
    });

    /*
     * read_answer() — check the pasted answer. When it cannot be used, the note for the chat is
     * already copied.
     */
    async function read_answer() {
        const text = by_id('ai-reply').value.trim();
        if (text === '') {
            say('Paste the whole answer first.');
            return;
        }
        const code = host.code();
        // The request is gone after a reload, but the answer still is for what is open here.
        const request = pending || { draft: host.draft(), fresh: code === null && (by_id('ai-fresh').checked || !host.can_change()), code: code || '' };
        try {
            const next = await check_reply(text, request);
            say('');
            show_proposal(next);
        } catch (error) {
            const entry = CONNECTIONS[state.active];
            const chat = entry ? entry.label : 'the chat';
            try {
                await navigator.clipboard.writeText(for_chat(repair_prompt(error.message)));
                say('This answer has a mistake that Moss could not mend. A note for ' + chat + ' is copied: paste it there, then paste the new answer here. (' + error.message + ')');
            } catch (blocked) {
                say(error.message + ' Ask ' + chat + ' to correct it, then paste the new answer.');
            }
        }
    }
    by_id('ai-read-reply').addEventListener('click', function () { void read_answer(); });
    by_id('ai-reply').addEventListener('paste', function () { setTimeout(read_answer, 0); });
    review.addEventListener('close', function () { look.clear(); });
    by_id('ai-accept').addEventListener('click', function () {
        review.close();
        if (proposal.project !== host.project()) {
            say('You switched projects, so the proposal was not used.');
            return;
        }
        by_id('ai-request').value = '';
        if (proposal.code !== undefined) {
            host.accept_code(proposal.code).then(function (message) { say(message || ''); }, function (error) { say(error.message); });
        } else {
            host.accept(proposal.spec);
        }
        by_id('ai-reply').value = '';
        by_id('ai-paste').hidden = true;
        by_id('ai-fresh').checked = false;
        show_active();
        say('Done. Try it in the preview, or describe another change. Undo brings back the previous version.');
    });
    const ready = load_ai().then(function (loaded) {
        state = loaded;
        show_active();
    });

    /*
     * ask_for(text, send) — write a request in the card, and send it when send is true
     */
    async function ask_for(text, send) {
        await ready;
        const field = by_id('ai-request');
        field.value = text;
        by_id('ai-card').scrollIntoView({ block: 'nearest' });
        field.focus();
        field.setSelectionRange(text.length, text.length);
        await offer_layout();
        if (!send) {
            say('Add anything that helps, then press ' + by_id('ai-build').textContent + '.');
            return;
        }
        await build();
    }
    return {
        ask: function (text, send) {
            ask_for(text, send).catch(function (error) { say(error.message); });
        },
    };
}
