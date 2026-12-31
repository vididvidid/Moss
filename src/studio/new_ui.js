'use strict';
/*
 * The one place where an extension begins: describe it, pick an example, or bring your own.
 */
import { glyph } from '../lib/glyphs.js';
import { RECIPES } from '../lib/site-recipes.js';
import { site_pattern } from '../lib/site_rules.js';
import { TEMPLATES } from '../lib/studio-templates.js';

const CHOICES = [
    ['popup', 'Count words', 'A small tool behind the toolbar icon', 'count'],
    ['panel', 'Clean up text', 'A side panel that stays open', 'clean'],
    ['collector', 'Save quotes', 'Keep what you select on any page', 'save'],
    ['blank', 'Empty', 'Start with one field and one button', 'plus'],
    ['page_links', 'List a page’s links', 'Read the page you are on', 'link'],
    ['page_helper', 'Helper on a website', 'A floating panel on sites you choose', 'panel'],
    ['web_lookup', 'Look something up', 'Get an answer from the web', 'globe'],
    ['recorder', 'Repeat my clicks', 'Record steps once, play them again', 'record'],
];
const FIRST_CHOICES = 4;

const STEP_TITLES = {
    start: 'What do you want to make?', site: 'Change a website', tool: 'Make a small tool', describe: 'Describe it to an AI',
};

// The website extensions people ask for most stay in view; the rest are one tap away.
const FIRST_RECIPES = ['dark_site', 'video_ads', 'hide_parts', 'sheet_summary', 'page_notes', 'price_watch'];

/*
 * origin_of(text) -> the origin of a website as people type it, '' for an empty field; throws
 * when it is not a website
 */
function origin_of(text) {
    const value = text.trim();
    if (value === '') {
        return '';
    }
    if (!/^https?:\/\//i.test(value)) {
        site_pattern(value.split('/')[0]);
        return 'https://' + new URL('https://' + value).host;
    }
    site_pattern(value);
    return new URL(value).origin;
}

/*
 * by_id(id) -> Studio control
 */
function by_id(id) {
    return document.getElementById(id);
}

/*
 * install_new(host) -> { open(site) }
 *   host.create(starter, site): make the project; host.describe(text): hand it to the AI
 *   host.create_site(recipe, site): make an extension that changes a website
 */
export function install_new(host) {
    const dialog = by_id('new-extension');
    let site = '';

    /*
     * begin(starter) -> true once the new project is open
     */
    function begin(starter) {
        try {
            host.create(starter, site);
            dialog.close();
            return true;
        } catch (error) {
            by_id('new-problem').textContent = error.message;
            return false;
        }
    }

    /*
     * add_card(place, title, note, symbol, on_click) -> one choice
     */
    function add_card(place, title, note, symbol, on_click) {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'new-card';
        const name = document.createElement('strong');
        name.textContent = title;
        const detail = document.createElement('small');
        detail.textContent = note;
        card.append(glyph(symbol), name, detail);
        card.addEventListener('click', on_click);
        by_id(place).append(card);
        return card;
    }

    /*
     * begin_site(id) — make a website extension, once it is known which website it is for
     */
    async function begin_site(id) {
        const problem = by_id('new-where-problem');
        problem.textContent = '';
        try {
            const address = origin_of(by_id('new-address').value);
            const sites = RECIPES[id].website.sites;
            if (address === '' && sites && sites.length === 0) {
                throw new Error('Type the website first, such as example.com.');
            }
            await host.create_site(id, address);
        } catch (error) {
            problem.textContent = error.message;
            by_id('new-address').focus();
        }
    }

    /*
     * go(step) — show one question
     */
    function go(step) {
        for (const part of dialog.querySelectorAll('[data-step]')) {
            part.hidden = part.dataset.step !== step;
        }
        by_id('new-title').textContent = STEP_TITLES[step];
        by_id('new-back').hidden = step === 'start';
        by_id('new-own').hidden = step !== 'start';
        by_id('new-problem').textContent = '';
        const field = { site: 'new-address', describe: 'new-request' }[step];
        if (field) {
            by_id(field).focus();
        }
    }

    for (const button of dialog.querySelectorAll('[data-go]')) {
        button.addEventListener('click', function () { go(button.dataset.go); });
    }
    by_id('new-back').addEventListener('click', function () { go('start'); });
    for (const [id, recipe] of Object.entries(RECIPES)) {
        const place = FIRST_RECIPES.includes(id) ? 'new-sites' : 'new-sites-more';
        const card = add_card(place, recipe.title, recipe.note, recipe.icon, function () { void begin_site(id); });
        card.dataset.recipe = id;
        card.title = recipe.category;
    }
    const listed = new Set();
    for (const [id, title, note, symbol] of CHOICES) {
        add_card(listed.size < FIRST_CHOICES ? 'new-choices' : 'new-tools-more', title, note, symbol, function () { begin(id); }).dataset.starter = id;
        listed.add(id);
    }
    for (const [id, entry] of Object.entries(TEMPLATES)) {
        if (!listed.has(id)) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'btn';
            button.dataset.starter = id;
            button.title = entry.description;
            button.textContent = entry.title;
            button.addEventListener('click', function () { begin(id); });
            by_id('new-others').append(button);
        }
    }
    by_id('new-address').addEventListener('input', function () {
        by_id('new-where-problem').textContent = '';
        try {
            site = origin_of(by_id('new-address').value);
        } catch (error) {
            site = ''; // still being typed; the message comes with the choice
        }
        by_id('new-code').href = 'script.html?new=' + encodeURIComponent(site);
    });
    by_id('new-describe').addEventListener('submit', function (event) {
        event.preventDefault();
        const text = by_id('new-request').value.trim();
        if (!text) {
            by_id('new-request').focus();
            return;
        }
        if (begin('blank')) {
            host.describe(site ? text + '\nIt is for ' + site + '.' : text);
        }
    });

    /*
     * open(address) — show the choices, optionally for one website
     */
    function open(address) {
        site = /^https?:\/\/[a-z0-9][a-z0-9.-]*(:[0-9]+)?$/i.test(address) ? address : '';
        by_id('new-address').value = site ? new URL(site).host : '';
        by_id('new-where-problem').textContent = '';
        by_id('new-problem').textContent = '';
        by_id('new-request').value = '';
        by_id('new-code').href = 'script.html?new=' + encodeURIComponent(site);
        by_id('new-discover').href = '../dashboard/index.html#discover' + (site ? '/site/' + encodeURIComponent(new URL(site).hostname) : '');
        dialog.showModal();
        go('start');
    }
    return { open };
}
