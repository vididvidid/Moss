'use strict';
/*
 * The Blocks tab beside a website (experimental): events and steps to snap together, and a button
 * that shows the result on the website. What the blocks mean is in lib/page_blocks.js.
 */
import { EVENTS, GROUPS, new_piece, put_blocks, read_blocks, STEPS, to_do } from '../lib/page_blocks.js';
import { pick_part } from '../lib/page_picker.js';
import { $, h } from '../workspace/common.js';
import { make_drop_list, make_draggable, moved } from './drag.js';

const MOST_WAITS = 250; // of a tenth of a second

/*
 * install_page_blocks(host) -> { refresh }
 * struct host {
 *     tab_id: number;             the website's tab
 *     code: () -> string;         the code in the editor
 *     set_code: (code) -> void;   put code in the editor
 *     show: () -> Promise;        save it and load the website again
 * }
 */
export function install_page_blocks(host) {
    let stacks = [];
    let active = 0;      // the event that a pressed block goes to
    let picking = false;

    /*
     * say(text) — the line beside Try it
     */
    function say(text) {
        $('blocks-say').textContent = text;
    }

    /*
     * commit() — the blocks changed: write the code, and draw them again
     */
    function commit() {
        host.set_code(put_blocks(host.code(), stacks));
        draw();
    }

    /*
     * pick(piece) — point at the website to choose the part this block is about
     */
    async function pick(piece) {
        if (picking) {
            return;
        }
        picking = true;
        say('Waiting for the website…');
        try {
            // A page that is still loading would take the pointer away with it.
            for (let i = 0; i < MOST_WAITS && $('live').dataset.kind === 'busy'; i++) {
                await new Promise(function (resolve) { setTimeout(resolve, 100); });
            }
            say('Now press that part on the website.');
            const [found] = await chrome.scripting.executeScript({ target: { tabId: host.tab_id }, func: pick_part });
            const part = found.result;
            if (!part) {
                say('The website loaded again. Press the button once more.');
                return;
            }
            if (part.one) {
                piece.part = { selector: part.one, name: part.name, one: part.one, all: part.all, count: part.count };
                commit();
            }
            say('');
        } catch (error) {
            say('This page cannot be pointed at. Load it again, then try once more.');
        } finally {
            picking = false;
        }
    }

    /*
     * part_field(piece) -> the chosen part, a way to choose it, and "all like it"
     */
    function part_field(piece) {
        const part = piece.part;
        const choose = h('button', { class: 'btn' + (part ? '' : ' primary'), type: 'button', on_click: function () { void pick(piece); } }, part ? part.name : 'Pick on the page');
        if (!part) {
            return [choose];
        }
        choose.title = part.selector;
        if (!(part.count > 1)) {
            return [choose];
        }
        const all = h('input', { type: 'checkbox' });
        all.checked = part.selector === part.all;
        all.addEventListener('change', function () {
            part.selector = all.checked ? part.all : part.one;
            commit();
        });
        return [choose, h('label', { class: 'pb-all' }, all, 'All ' + part.count + ' like it')];
    }

    /*
     * fields_of(kinds, piece) -> the controls inside one block
     */
    function fields_of(kinds, piece) {
        const out = [];
        for (const field of kinds[piece.type].fields) {
            if (field.kind === 'part') {
                out.push(...part_field(piece));
                continue;
            }
            const input = h('input', { type: field.kind, 'aria-label': field.label, step: 'any' });
            input.value = piece[field.id];
            input.addEventListener('change', function () {
                piece[field.id] = field.kind === 'number' ? Number(input.value) : input.value;
                commit();
            });
            out.push(h('label', { class: 'pb-field' }, field.label, input));
        }
        return out;
    }

    /*
     * tool(text, label, on_click) -> a small button on a block
     */
    function tool(text, label, on_click) {
        return h('button', { class: 'pb-tool', type: 'button', title: label, 'aria-label': label, on_click }, text);
    }

    /*
     * step_card(stack, index) -> one step
     */
    function step_card(stack, index) {
        const step = stack.steps[index];
        const kind = STEPS[step.type];
        const card = h('li', { class: 'pb-step', 'data-group': kind.group, 'data-step': step.type },
            h('div', { class: 'pb-head' }, h('strong', null, kind.title),
                index > 0 ? tool('↑', 'Move up', function () {
                    stack.steps = moved(stack.steps, index, index - 1);
                    commit();
                }) : null,
                tool('×', 'Remove this block', function () {
                    stack.steps.splice(index, 1);
                    commit();
                })),
            h('div', { class: 'pb-fields' }, fields_of(STEPS, step)));
        make_draggable(card, 'page-step', { stack, index });
        return card;
    }

    /*
     * stack_card(index) -> an event with its steps, which takes blocks that are dropped on it
     */
    function stack_card(index) {
        const stack = stacks[index];
        const list = h('ol', { class: 'pb-steps' });
        for (let i = 0; i < stack.steps.length; i++) {
            list.append(step_card(stack, i));
        }
        make_drop_list(list, ['page-step', 'page-new'], function (piece, at) {
            if (piece.kind === 'page-new') {
                stack.steps.splice(at, 0, new_piece(STEPS, piece.value));
            } else if (piece.value.stack === stack) {
                stack.steps = moved(stack.steps, piece.value.index, at);
            } else {
                stack.steps.splice(at, 0, piece.value.stack.steps.splice(piece.value.index, 1)[0]);
            }
            active = index;
            commit();
        });
        const card = h('section', { class: 'pb-stack' + (index === active ? ' is-active' : ''), 'data-event': stack.type },
            h('div', { class: 'pb-event' },
                h('div', { class: 'pb-head' }, h('strong', null, EVENTS[stack.type].title), stacks.length > 1 ? tool('×', 'Remove this event', function () {
                    stacks.splice(index, 1);
                    active = 0;
                    commit();
                }) : null),
                h('div', { class: 'pb-fields' }, fields_of(EVENTS, stack))),
            list, stack.steps.length === 0 ? h('p', { class: 'pb-empty' }, 'Press a block below, or drag it here.') : null);
        card.addEventListener('pointerdown', function () {
            active = index;
            for (const other of $('blocks-stacks').children) {
                other.classList.toggle('is-active', other === card);
            }
        });
        return card;
    }

    /*
     * draw() — the blocks as they are now
     */
    function draw() {
        const cards = [];
        for (let i = 0; i < stacks.length; i++) {
            cards.push(stack_card(i));
        }
        $('blocks-stacks').replaceChildren(...cards);
    }

    /*
     * refresh() — follow the code, which may have been changed by hand or by an AI
     */
    function refresh() {
        const code = host.code();
        if (stacks.length > 0 && !$('blocks-work').hidden && put_blocks(code, stacks) === code) {
            return; // these very blocks: someone may be choosing a part for one of them
        }
        const found = read_blocks(code);
        $('blocks-tab').hidden = found === null;
        if (found === null) {
            return;
        }
        $('blocks-by-hand').hidden = !found.by_hand;
        $('blocks-work').hidden = found.by_hand;
        stacks = found.stacks;
        active = Math.min(active, stacks.length - 1);
        draw();
    }

    for (const [group, title] of GROUPS) {
        const row = h('div', { class: 'pb-chips' });
        for (const [type, kind] of Object.entries(STEPS)) {
            if (kind.group === group) {
                const chip = h('button', { class: 'pb-chip', type: 'button', 'data-group': group, 'data-add': type, on_click: function () {
                    stacks[active].steps.push(new_piece(STEPS, type));
                    commit();
                } }, kind.title);
                make_draggable(chip, 'page-new', type);
                row.append(chip);
            }
        }
        $('blocks-palette').append(h('h3', null, title), row);
    }
    const row = h('div', { class: 'pb-chips' });
    for (const [type, kind] of Object.entries(EVENTS)) {
        row.append(h('button', { class: 'pb-chip', type: 'button', 'data-group': 'event', 'data-add-event': type, on_click: function () {
            stacks.push(new_piece(EVENTS, type));
            active = stacks.length - 1;
            commit();
        } }, kind.title));
    }
    $('blocks-palette').append(h('h3', null, 'Start with'), row);
    $('blocks-try').addEventListener('click', async function () {
        const missing = to_do(stacks);
        if (missing) {
            say(missing);
            return;
        }
        say('Loading the website…');
        await host.show();
        say($('live-say').textContent);
    });
    $('blocks-again').addEventListener('click', commit);
    $('blocks-again').addEventListener('click', refresh);
    refresh();
    return { refresh };
}
