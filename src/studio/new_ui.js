'use strict';
/*
 * The one place where an extension begins: describe it, pick an example, or bring your own.
 */
import { glyph } from '../lib/glyphs.js';
import { one_host } from '../lib/one_host.js';
import { SIZES } from '../lib/reading_preset.js';
import { GOALS, suggested } from '../lib/recipe_goals.js';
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
    reading: 'Larger article text',
};
const FIRST_SIZE = 22;

// Starting points for the AI that no ready-made extension covers. Pressing one writes it down.
const IDEAS = [
    'Make this website look like an old film, with one color and large titles',
    'Move the button I use most to the top of the page',
    'Add a button that copies the title, the price and the link',
    'Show only results with four stars or more',
];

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
 * install_new(host) -> { open(site, step) }
 *   host.create(starter, site, step): make the project; step: the question it was made from
 *   host.describe(text): hand it to the AI
 *   host.create_site(recipe, site): make an extension that changes a website
 *   host.create_blocks(name): make one with blocks for that website; only beside a website
 *   host.create_reading(preset): make the reading preset (lib/reading_preset.js) for that website
 *   host.beside: the website's tab when this is its side panel, where only that website is changed; 0
 */
export function install_new(host) {
    const dialog = by_id('new-extension');
    let site = '';
    let goal = '';
    let first = 'start';
    let trail = []; // the questions so far, the one that shows last

    /*
     * begin(starter) -> true once the new project is open
     */
    function begin(starter) {
        try {
            host.create(starter, site, trail[trail.length - 1]);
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
            const address = host.beside && site ? site : origin_of(by_id('new-address').value);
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
     * show_recipes() — the choices for this goal and website, and the AI for everything else
     */
    function show_recipes() {
        for (const button of by_id('new-goals').children) {
            button.setAttribute('aria-pressed', String(button.dataset.goal === goal));
        }
        by_id('new-sites').replaceChildren();
        for (const id of suggested(goal, site === '' ? '' : new URL(site).host)) {
            const recipe = RECIPES[id];
            add_card('new-sites', recipe.title, recipe.note, recipe.icon, function () { void begin_site(id); }).dataset.recipe = id;
        }
        const own = add_card('new-sites', host.beside ? 'Write it in your words' : 'Something else',
            host.beside ? 'An AI builds it for this website' : 'Write it in your words, and an AI builds it', 'plus', function () { go('describe'); });
        own.classList.add('is-other');
        if (host.beside) {
            const blocks = add_card('new-sites', 'Build with blocks', 'Experimental. No AI and no code', 'blocks', function () { host.create_blocks(new URL(site).hostname); });
            blocks.id = 'new-blocks';
            by_id('new-sites').prepend(own, blocks);
            if (one_host(new URL(site).protocol === 'https:' ? new URL(site).hostname : '').host !== '') {
                const reading = add_card('new-sites', 'Larger article text', 'Only the text of an article, 18 to 26 pixels', 'text', function () { go('reading'); });
                reading.id = 'new-reading';
                blocks.after(reading);
            }
        }
    }

    /*
     * go(step) — on to this question
     */
    function go(step) {
        trail.push(step);
        show(step);
    }

    /*
     * show(step) — show one question
     */
    function show(step) {
        for (const part of dialog.querySelectorAll('[data-step]')) {
            part.hidden = part.dataset.step !== step;
        }
        by_id('new-title').textContent = host.beside && step === 'site' ? 'Change ' + new URL(site).host : STEP_TITLES[step];
        by_id('new-back').hidden = trail.length < 2;
        by_id('new-own').hidden = step !== first;
        by_id('new-problem').textContent = '';
        if (step === 'reading') {
            by_id('new-reading-where').textContent = 'It works on every page of https://' + new URL(site).hostname + ' that has a plain article, and nowhere else.';
            by_id('new-reading-sizes').querySelector('input:checked').focus();
        }
        const field = { site: 'new-address', describe: 'new-request' }[step];
        if (field && !by_id(field).closest('[hidden]')) {
            by_id(field).focus();
        }
    }

    for (const button of dialog.querySelectorAll('[data-go]')) {
        button.addEventListener('click', function () { go(button.dataset.go); });
    }
    by_id('new-back').addEventListener('click', function () {
        trail.pop();
        show(trail[trail.length - 1]);
    });
    for (const { id, title } of [{ id: '', title: 'Popular' }, ...GOALS]) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'chip-choice';
        button.dataset.goal = id;
        button.textContent = title;
        button.addEventListener('click', function () {
            goal = id;
            show_recipes();
        });
        by_id('new-goals').append(button);
    }
    for (const size of SIZES) {
        const label = document.createElement('label');
        const choice = document.createElement('input');
        choice.type = 'radio';
        choice.name = 'reading-size';
        choice.value = String(size);
        choice.checked = size === FIRST_SIZE;
        label.append(choice, ' ' + size);
        by_id('new-reading-sizes').append(label);
    }
    by_id('new-reading-form').addEventListener('submit', async function (event) {
        event.preventDefault();
        const size = Number(by_id('new-reading-sizes').querySelector('input:checked').value);
        try {
            await host.create_reading({ version: 1, host: new URL(site).hostname, size });
        } catch (error) {
            by_id('new-problem').textContent = error.message;
        }
    });
    for (const idea of IDEAS) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'chip-choice';
        button.textContent = idea;
        button.addEventListener('click', function () {
            by_id('new-request').value = idea;
            by_id('new-request').focus();
        });
        by_id('new-ideas').append(button);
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
        show_recipes();
    });
    by_id('new-describe').addEventListener('submit', function (event) {
        event.preventDefault();
        const text = by_id('new-request').value.trim();
        if (!text) {
            by_id('new-request').focus();
            return;
        }
        if (begin('blank')) {
            host.describe(site ? text + (host.beside ? '\nThe website I have open is ' + site + '. Use only that one when this is about a website.' : '\nIt is for ' + site + '.') : text);
        }
    });

    /*
     * open(address, step) — show the choices, optionally for one website and at a later question
     */
    function open(address, step) {
        site = /^https?:\/\/[a-z0-9][a-z0-9.-]*(:[0-9]+)?$/i.test(address) ? address : '';
        by_id('new-address').value = site ? new URL(site).host : '';
        by_id('new-where-problem').textContent = '';
        by_id('new-problem').textContent = '';
        by_id('new-request').value = '';
        by_id('new-code').href = 'script.html?new=' + encodeURIComponent(site);
        by_id('new-discover').href = '../dashboard/index.html#discover' + (site ? '/site/' + encodeURIComponent(new URL(site).hostname) : '');
        goal = '';
        show_recipes();
        if (host.beside && site) {
            first = 'site';
            by_id('new-where').hidden = true;
            by_id('new-what').hidden = true;
            by_id('new-ask').textContent = 'What should change on ' + new URL(site).host + '?';
            by_id('new-full').hidden = false;
            by_id('new-code').href += '&tab=' + host.beside;
            by_id('new-own').querySelector('[href*=import]').hidden = true;
            by_id('new-full').href = 'index.html?new=' + encodeURIComponent(site);
            dialog.show(); // it is the whole panel, so nothing lies behind it
        } else {
            dialog.showModal();
        }
        trail = [];
        go(first);
        if (!host.beside && ['site', 'tool', 'describe'].includes(step)) {
            go(step);
        }
    }
    return { open };
}
