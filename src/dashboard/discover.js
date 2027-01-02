'use strict';
/*
 * Discover: search extensions other people share, see what one can do, and add it.
 * #discover opens it, #discover/site/<host> lists what exists for one website.
 */
import { app_icon, icon_url } from '../lib/app_icon.js';
import { app_picture } from '../lib/app_library.js';
import { plan } from '../lib/bundler.js';
import { COLLECTIONS } from '../lib/collections.js';
import { check_record, copy_of, review_state } from '../lib/example_record.js';
import { change_look } from '../lib/extensions_list.js';
import { fetch_text } from '../lib/github.js';
import { offers_for_site, PAGE_SIZE, search_market, short_count } from '../lib/market.js';
import { MISSING_HEADER, parse_meta } from '../lib/meta.js';
import { request_permissions_for } from '../lib/permissions.js';
import { plain_access } from '../lib/plain_access.js';
import { site_summary } from '../lib/site_rules.js';
import * as store from '../lib/store.js';
import { source_create } from '../lib/updater.js';
import { $, app, h, hooks, sources, toast } from '../workspace/common.js';
import { already_imported, lookup, open_import } from './import.js';

const TOPICS = ['Dark mode', 'YouTube', 'Ads', 'Reddit', 'Shopping', 'Translate', 'GitHub', 'Downloads'];

// What is on the page: how to ask for more of it, and what came so far.
const found = { ask: null, page: 0, more: false, offers: [], shown: 0, turn: 0 };

/*
 * facts(offer) -> "by Ana · 58K installs · MIT · updated 2026"
 */
function facts(offer) {
    const out = [];
    if (offer.author) {
        out.push('by ' + offer.author);
    }
    if (offer.installs) {
        out.push(short_count(offer.installs) + ' installs');
    }
    if (offer.stars) {
        out.push(short_count(offer.stars) + ' stars');
    }
    if (offer.license) {
        out.push(offer.license);
    }
    if (offer.updated) {
        out.push('updated ' + offer.updated.slice(0, 4));
    }
    return out.join(' · ');
}

/*
 * picture_of(offer) -> its icon, the same one it has once it is added
 */
function picture_of(offer) {
    return app_picture({ name: offer.name, icon: icon_url(app_icon(offer.id)) });
}

/*
 * access_rows(planned, meta) -> what the code may reach, in list items
 */
function access_rows(planned, meta) {
    const rows = [h('li', null, meta.sandbox === 'extension' ? site_summary(meta) : 'Works on ' + site_summary(meta).replace('All websites', 'all websites'))];
    for (const text of plain_access(planned)) {
        rows.push(h('li', null, text));
    }
    return rows;
}

/*
 * add_offer(offer, code) — store it, linked to its source, and switch it on. The permission
 * question has to come first: Chrome only shows it straight after a click.
 */
async function add_offer(offer, code) {
    const missing = await request_permissions_for(code);
    const source = await source_create(offer.code_url, offer.name + (offer.author ? ' by ' + offer.author : ''), code, app.settings);
    const id = store.new_id();
    await change_look(id, offer.folder ? { seed: offer.id, folder: offer.folder } : { seed: offer.id });
    app.scripts[id] = await store.put_script({ id, code, enabled: missing.length === 0, source, created_at: Date.now() });
    await store.record_update(id, { status: 'current', error: null });
    hooks.changed();
    toast(missing.length ? `${offer.name} is added but off: it still needs ${missing.join(', ')}.` : `${offer.name} is on. Reload open pages to see it.`);
}

/*
 * review(offer, button) — fetch the code, say what it can do, and ask before adding it
 */
async function review(offer, button) {
    if (offer.kind === 'project') {
        open_import();
        $('im-url').value = offer.code_url;
        await lookup();
        return;
    }
    button.disabled = true;
    button.textContent = 'Checking…';
    button.setAttribute('aria-busy', 'true');
    const dialog = $('offer-dialog');
    try {
        const code = await fetch_text(offer.code_url, { token: '' });
        const parsed = parse_meta(code);
        if (parsed.errors.includes(MISSING_HEADER)) {
            throw new Error('This is not a userscript.');
        }
        const planned = await plan({ id: 'offer', code, options: {} }, { sources: sources(), settings: app.settings, target: 'moss' });
        if (planned.errors.length) {
            throw new Error('Moss cannot run this one: ' + planned.errors[0]);
        }
        const add = h('button', { class: 'btn primary', type: 'button', id: 'offer-add' }, 'Add and switch on');
        add.addEventListener('click', async function () {
            add.disabled = true;
            try {
                await add_offer(offer, code);
                button.textContent = 'Added';
                dialog.close();
            } catch (error) {
                add.disabled = false;
                toast(error.message, 'error');
            }
        });
        dialog.replaceChildren(
            h('div', { class: 'sheet-head' }, picture_of(offer), h('div', { class: 'sheet-text' }, h('h2', null, offer.name), h('p', null, facts(offer)))),
            h('ul', { class: 'offer-access' }, access_rows(planned, parsed.meta)),
            h('p', { class: 'hint' }, 'Written by someone else, not checked by Moss. It can read and change the pages it works on. Add it only if you trust the author.'),
            h('p', null, h('a', { href: offer.page_url, target: '_blank', rel: 'noopener noreferrer' }, 'Read the code and reviews')),
            h('form', { class: 'row end', method: 'dialog' }, h('button', { class: 'btn' }, 'Cancel'), add));
        dialog.showModal();
        button.textContent = 'Add';
    } catch (error) {
        button.textContent = 'Add';
        toast(error.message, 'error');
    }
    button.removeAttribute('aria-busy');
    button.disabled = already_imported(offer.code_url);
}

/*
 * offer_card(offer) -> one result
 */
function offer_card(offer) {
    const added = already_imported(offer.code_url);
    const button = h('button', { class: 'btn', type: 'button', disabled: added }, added ? 'Added' : offer.kind === 'project' ? 'Look inside' : 'Add');
    button.setAttribute('aria-label', button.textContent + ' ' + offer.name);
    button.addEventListener('click', function () { void review(offer, button); });
    return h('article', { class: 'offer', 'data-offer': offer.id }, picture_of(offer),
        h('div', { class: 'offer-text' }, h('strong', null, offer.name), h('p', null, offer.about), h('small', null, facts(offer))), button);
}

/*
 * clear_ghosts() — take away the shapes that stood in for results
 */
function clear_ghosts() {
    for (const ghost of $('offers').querySelectorAll('.offer-ghost')) {
        ghost.remove();
    }
}

/*
 * show_offers() — draw the next batch of results
 */
function show_offers() {
    clear_ghosts();
    const cards = [];
    for (const offer of found.offers.slice(found.shown, found.shown + PAGE_SIZE)) {
        cards.push(offer_card(offer));
    }
    found.shown += cards.length;
    $('offers').append(...cards);
    $('offers-more').hidden = found.shown >= found.offers.length && !found.more;
}

/*
 * load_more() — the rest of what came, then the next page from the catalog
 */
async function load_more() {
    if (found.shown >= found.offers.length) {
        const turn = found.turn;
        found.page++;
        const answer = await found.ask(found.page);
        if (turn !== found.turn) {
            return; // another search has started
        }
        found.offers.push(...answer.offers);
        found.more = answer.more;
    }
    show_offers();
}

/*
 * start(title, ask) — a new list of results; ask(page) -> { offers, more }
 */
async function start(title, ask) {
    const turn = ++found.turn;
    Object.assign(found, { ask, page: 0, more: false, offers: [], shown: 0 });
    $('offers-title').textContent = title;
    $('offers-area').hidden = false;
    $('collections').hidden = true;
    const ghosts = [];
    for (let i = 0; i < 6; i++) {
        ghosts.push(h('div', { class: 'offer-ghost', 'aria-hidden': 'true' }));
    }
    $('offers').replaceChildren(...ghosts);
    $('offers-more').hidden = true;
    $('offers-state').textContent = 'Searching…';
    try {
        await load_more();
        if (turn === found.turn) {
            $('offers-state').textContent = found.offers.length ? '' : 'Nothing found. Try other words, or make it yourself with New extension.';
        }
    } catch (error) {
        if (turn === found.turn) {
            clear_ghosts();
            $('offers-state').textContent = error.message;
        }
    }
}

/*
 * search(text) — find extensions by words; an empty search goes back to the start
 */
function search(text) {
    const words = text.trim();
    const place = $('market-place').value;
    if (words === '') {
        found.turn++;
        $('offers-area').hidden = true;
        $('collections').hidden = false;
        return;
    }
    void start(`Results for “${words}”`, function (page) { return search_market(words, place, page); });
}

/*
 * render_collections() — hand-picked extensions, shown before a search
 */
function render_collections() {
    const nodes = [];
    for (const collection of COLLECTIONS) {
        const cards = [];
        for (const offer of collection.offers) {
            cards.push(offer_card(offer));
        }
        nodes.push(h('h2', null, collection.title), h('p', { class: 'hint' }, collection.note), h('div', { class: 'offers' }, cards));
    }
    $('collections').replaceChildren(...nodes);
}

/*
 * example_card(record, code, state) -> one reviewed example, with everything one should know first
 */
function example_card(record, code, state) {
    const copy = h('button', { class: 'btn', type: 'button', 'aria-label': 'Make my own copy of ' + record.name }, 'Make my own copy');
    copy.addEventListener('click', async function () {
        const id = store.new_id();
        app.scripts[id] = await store.put_script(copy_of(record, code, id));
        hooks.changed();
        toast(record.name + ' is yours to change. It is off until you switch it on.');
    });
    const facts_list = h('ul', { class: 'offer-access' }, h('li', null, 'Works on ' + record.scope.join(', ')));
    for (const text of [record.action, ...record.limits, 'To undo it: ' + record.restore]) {
        facts_list.append(h('li', null, text));
    }
    return h('article', { class: 'offer example' }, app_picture({ name: record.name, icon: icon_url(app_icon(record.name)) }),
        h('div', { class: 'offer-text' }, h('strong', null, record.name), h('p', null, record.purpose),
            h('small', null, 'by ' + record.author + ' · ' + record.license + ' · ' + state.text), facts_list), copy);
}

/*
 * render_examples() — the examples that came with Moss and have a review that still counts. None
 * has one yet, so nothing shows. Anything incomplete, changed or late is left out.
 */
async function render_examples() {
    const list = await (await fetch(chrome.runtime.getURL('src/examples/reviewed.json'))).json();
    const cards = [];
    for (const item of list) {
        try {
            const record = check_record(item);
            const code = await (await fetch(chrome.runtime.getURL('src/examples/' + record.code))).text();
            const state = await review_state(record, code, new Date().toISOString().slice(0, 10));
            if (state.reviewed) {
                cards.push(example_card(record, code, state));
            }
        } catch (error) {
            console.warn('Moss: an example is not listed', error.message);
        }
    }
    if (cards.length > 0) {
        $('collections').prepend(h('h2', null, 'Looked after'), h('p', { class: 'hint' }, 'Small examples with a review. Your copy is your own and gets no updates.'), h('div', { class: 'offers' }, cards));
    }
}

/*
 * install_discover() -> { show(id, focus) }
 */
export function install_discover() {
    for (const topic of TOPICS) {
        $('topics').append(h('button', {
            class: 'btn', type: 'button',
            on_click: function () {
                $('market-search').value = topic;
                search(topic);
            },
        }, topic));
    }
    $('market-form').addEventListener('submit', function (event) {
        event.preventDefault();
        search($('market-search').value);
    });
    $('market-search').addEventListener('input', function (event) {
        if (event.target.value === '') {
            search('');
        }
    });
    $('market-place').addEventListener('change', function () { search($('market-search').value); });
    $('offers-more').addEventListener('click', async function () {
        $('offers-more').disabled = true;
        try {
            await load_more();
        } catch (error) {
            toast(error.message, 'error');
        }
        $('offers-more').disabled = false;
    });

    /*
     * show(id, focus) — open Discover, for one website when the address names it
     */
    function show(id, focus) {
        render_collections();
        void render_examples();
        const host = decodeURIComponent(focus);
        if (id === 'site' && /^[a-z0-9.-]+$/i.test(host)) {
            $('market-search').value = '';
            void start('For ' + host, function (page) { return offers_for_site(host, page); });
        }
    }
    return { show };
}
