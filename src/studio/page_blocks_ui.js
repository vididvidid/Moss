'use strict';
/*
 * The Blocks tab beside a website (experimental): events and steps to snap together, and a button
 * that shows the result on the website. What the blocks mean is in lib/page_blocks.js.
 */
import { EVENTS, GROUPS, is_sure, new_piece, put_blocks, read_blocks, STEPS, to_do } from '../lib/page_blocks.js';
import { pick_part } from '../lib/page_picker.js';
import { part_mark } from '../lib/sure_part.js';
import { $, h } from '../workspace/common.js';
import { make_drop_list, make_draggable, moved } from './drag.js';

const MOST_WAITS = 250; // of a tenth of a second
const ONCE = '[data-moss-once] { display: none !important; }';

/*
 * hide_once(selector) -> whether a part is hidden until the page loads again; '' shows it again.
 * Runs inside the website, so it may not use anything outside itself.
 */
function hide_once(selector) {
    for (const part of document.querySelectorAll('[data-moss-once]')) {
        part.removeAttribute('data-moss-once');
    }
    const part = selector === '' ? null : document.querySelector(selector);
    if (part !== null) {
        part.setAttribute('data-moss-once', '');
    }
    return part !== null;
}

/*
 * install_page_blocks(host) -> { refresh, told(kind, text) }
 * struct host {
 *     tab_id: number;             the website's tab
 *     code: () -> string;         the code in the editor
 *     set_code: (code) -> void;   put code in the editor
 *     show: () -> Promise;        save it, load the website again and say how it went, through told
 * }
 */
export function install_page_blocks(host) {
    let stacks = [];
    let active = 0;      // the event that a pressed block goes to
    let picking = false;
    let stopped = false; // the person gave up picking before the website was ready
    let follows = false; // the line beside Try it says what was seen on the website
    let waits = false;   // the last look found a change that waits for its part
    let weak = null;     // { piece, selector, tried }: a part that cannot be remembered

    /*
     * say(text) — the line beside Try it
     */
    function say(text) {
        $('blocks-say').textContent = text;
    }

    /*
     * told(kind, text) — what is said about the website now; an earlier success must not stay
     */
    function told(kind, text) {
        if (follows) {
            say(text);
        }
        let differs = waits !== (kind === 'unsure');
        waits = kind === 'unsure';
        if (weak !== null && weak.tried && kind === 'busy') {
            weak.tried = false; // the page that it was hidden on is gone
            say('The page loaded again and shows that part. Nothing was saved.');
            differs = true;
        }
        if (differs && kind !== 'edited') {
            draw(); // only then: someone may be typing in a block
        }
    }

    /*
     * commit() — the blocks changed: write the code, and draw them again. What was seen on the
     * website was about the blocks before.
     */
    function commit() {
        follows = false;
        waits = false;
        say('');
        host.set_code(put_blocks(host.code(), stacks));
        draw();
    }

    /*
     * focus_on(piece) — put the keyboard on the button that chooses this block's part
     */
    function focus_on(piece) {
        for (const button of $('blocks-stacks').querySelectorAll('[data-key$=pick]')) {
            const [stack, step] = button.dataset.key.split(' ');
            if (stacks[stack].steps[step] === piece) {
                button.focus();
            }
        }
    }

    /*
     * in_page(func, args) -> what func gives inside the website
     */
    async function in_page(func, args) {
        return (await chrome.scripting.executeScript({ target: { tabId: host.tab_id }, func, args }))[0].result;
    }

    /*
     * drop_weak() — forget the part that cannot be remembered, and show it on the website again
     */
    async function drop_weak() {
        const was = weak;
        weak = null;
        if (was !== null && was.tried) {
            await in_page(hide_once, ['']).catch(function () {}); // a page that is gone shows it anyway
        }
    }

    /*
     * try_once() — hide the part on this page only. Nothing is saved.
     */
    async function try_once() {
        try {
            await chrome.scripting.insertCSS({ target: { tabId: host.tab_id }, css: ONCE });
            weak.tried = await in_page(hide_once, [weak.selector]);
            say(weak.tried ? 'Hidden until the page loads again. Nothing is saved.' : 'That part is gone. Cancel, then pick again.');
        } catch (error) {
            say('This page cannot be changed. Load it again, then try once more.');
        }
        draw();
    }

    /*
     * cancel_weak() — back to the block as it was before picking
     */
    async function cancel_weak() {
        const piece = weak.piece;
        await drop_weak();
        say('');
        draw();
        focus_on(piece);
    }

    /*
     * keep(piece, part) — use the picked part. A change that must stay on one part only takes a part
     * that Moss can tell apart from others; any other part can be tried once.
     */
    async function keep(piece, part) {
        if (!STEPS[piece.type].sure) {
            piece.part = { selector: part.one, name: part.name, one: part.one, all: part.all, count: part.count };
            commit();
            return;
        }
        const chosen = { selector: part.one, name: part.name, how: part.how, mark: await in_page(part_mark, [part.one]) };
        if (is_sure(chosen)) {
            piece.part = chosen;
            commit();
            focus_on(piece);
            return;
        }
        weak = { piece, selector: part.one, tried: false };
        follows = false;
        draw();
        say('Moss cannot be sure to find that part again, so it is not saved. Try it once, or cancel.');
        const once = $('blocks-stacks').querySelector('[data-key$=once]');
        if (once !== null) {
            once.focus();
        }
    }

    /*
     * pick(piece) — point at the website to choose the part this block is about
     */
    async function pick(piece) {
        if (picking) {
            return;
        }
        picking = true;
        stopped = false;
        follows = false;
        $('blocks-stop').hidden = false;
        await drop_weak();
        draw();
        say('Waiting for the website…');
        try {
            // A page that is still loading would take the pointer away with it.
            for (let i = 0; i < MOST_WAITS && $('live').dataset.kind === 'busy'; i++) {
                await new Promise(function (resolve) { setTimeout(resolve, 100); });
            }
            if (stopped) {
                say('');
                return;
            }
            say('Now press that part on the website.');
            const part = await in_page(pick_part, []);
            if (!part) {
                say('The website loaded again. Press the button once more.');
                return;
            }
            say('');
            if (part.one) {
                await keep(piece, part);
            }
        } catch (error) {
            say('This page cannot be pointed at. Load it again, then try once more.');
        } finally {
            picking = false;
            $('blocks-stop').hidden = true;
        }
    }

    /*
     * stop_picking() — give up pointing at the website, as the Escape key does there
     */
    async function stop_picking() {
        if (picking) {
            stopped = true;
            await in_page(function () { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true })); }, []).catch(function () {});
        }
    }

    /*
     * part_field(piece, key) -> the chosen part, a way to choose it, and "all like it". A part that
     * cannot be remembered gets its two choices instead.
     */
    function part_field(piece, key) {
        const part = piece.part;
        if (weak !== null && weak.piece === piece) {
            return [
                h('button', { class: 'btn primary', type: 'button', 'data-key': key + ' once', on_click: function () { void try_once(); } }, weak.tried ? 'Try once again' : 'Try once'),
                h('button', { class: 'btn', type: 'button', 'data-key': key + ' cancel', on_click: function () { void cancel_weak(); } }, 'Cancel'),
            ];
        }
        const choose = h('button', { class: 'btn' + (part ? '' : ' primary'), type: 'button', 'data-key': key + ' pick', on_click: function () { void pick(piece); } }, part ? part.name : 'Pick on the page');
        if (!part) {
            return [choose];
        }
        choose.title = part.selector;
        choose.setAttribute('aria-label', part.name + '. Pick another part');
        if (STEPS[piece.type].sure && !is_sure(part)) {
            return [choose, h('small', null, 'Hides everything that fits. Pick again to keep it on one part.')];
        }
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
     * choice_field(piece, field, key) -> one of a few values, shown on the website as soon as it is chosen
     */
    function choice_field(piece, field, key) {
        const input = h('select', { 'data-key': key + ' ' + field.id });
        for (const value of field.options) {
            input.append(h('option', { value: String(value) }, String(value)));
        }
        input.value = String(piece[field.id]);
        input.addEventListener('change', function () {
            piece[field.id] = Number(input.value);
            piece.off = undefined;
            commit();
            void show_now();
        });
        return h('label', { class: 'pb-field' }, field.label, input);
    }

    /*
     * off_field(step, key) -> leave this step off without losing it, or use it again; null when there
     * is no reason to offer it
     */
    function off_field(step, key) {
        const kind = STEPS[step.type];
        const useful = step.off || step.type === 'article' || (waits && kind.sure && step.part && is_sure(step.part));
        if (!useful) {
            return null;
        }
        const label = step.type === 'article' ? (step.off ? 'Use this size' : 'Show the original') : step.off ? 'Use it' : 'Leave it off';
        return h('button', { class: 'btn', type: 'button', 'data-key': key + ' off', on_click: function () {
            step.off = step.off ? undefined : true;
            commit();
            void show_now();
        } }, label);
    }

    /*
     * fields_of(kinds, piece, key) -> the controls inside one block; key says which block it is
     */
    function fields_of(kinds, piece, key) {
        const out = [];
        for (const field of kinds[piece.type].fields) {
            if (field.kind === 'part') {
                out.push(...part_field(piece, key));
                continue;
            }
            if (field.kind === 'choice') {
                out.push(choice_field(piece, field, key));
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
        const key = stacks.indexOf(stack) + ' ' + index;
        const card = h('li', { class: 'pb-step' + (step.off ? ' is-off' : ''), 'data-group': kind.group, 'data-step': step.type },
            h('div', { class: 'pb-head' }, h('strong', null, kind.title),
                index > 0 ? tool('↑', 'Move up', function () {
                    stack.steps = moved(stack.steps, index, index - 1);
                    commit();
                }) : null,
                tool('×', 'Remove this block', function () {
                    stack.steps.splice(index, 1);
                    if (weak !== null && weak.piece === step) {
                        void drop_weak();
                    }
                    commit();
                })),
            h('div', { class: 'pb-fields' }, fields_of(STEPS, step, key), off_field(step, key)));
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
                h('div', { class: 'pb-fields' }, fields_of(EVENTS, stack, String(index)))),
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
     * draw() — the blocks as they are now; the keyboard stays where it was
     */
    function draw() {
        const key = document.activeElement === null ? undefined : document.activeElement.dataset.key;
        const cards = [];
        for (let i = 0; i < stacks.length; i++) {
            cards.push(stack_card(i));
        }
        $('blocks-stacks').replaceChildren(...cards);
        const again = key === undefined ? null : $('blocks-stacks').querySelector('[data-key="' + key + '"]');
        if (again !== null) {
            again.focus();
        }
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

    /*
     * show_now() — save the blocks and see them on the website. From then on the line beside Try it
     * follows what the live check says, also when the person goes to another page.
     */
    async function show_now() {
        const missing = weak !== null ? 'Choose Try once or Cancel first.' : to_do(stacks);
        if (missing) {
            say(missing);
            return;
        }
        follows = true;
        say('Loading the website…');
        await host.show();
    }
    $('blocks-try').addEventListener('click', show_now);
    $('blocks-stop').addEventListener('click', stop_picking);
    $('blocks-again').addEventListener('click', commit);
    $('blocks-again').addEventListener('click', refresh);
    refresh();
    return { refresh, told, stop_picking };
}
