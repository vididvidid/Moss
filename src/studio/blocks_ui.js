'use strict';

import { BLOCK_GROUPS, BLOCKS, blocks_match, MAX_BLOCKS, new_block, STACKS } from '../lib/studio-blocks.js';
import { make_drop_list, make_draggable, moved } from './drag.js';

// The Simple view starts with these. A search or "Show all steps" brings the rest.
const COMMON = ['tidy', 'replace', 'count', 'sort_lines', 'unique_lines', 'keep_lines', 'prefix_lines', 'save'];

/*
 * by_id(id) -> Studio control
 */
function by_id(id) {
    return document.getElementById(id);
}

/*
 * small_button(text, label, on_click) -> compact card control with a full accessible name
 */
function small_button(text, label, on_click) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'block-tool';
    button.textContent = text;
    button.setAttribute('aria-label', label);
    button.title = label;
    button.addEventListener('click', on_click);
    return button;
}

/*
 * install_blocks(host) -> { refresh } for the block editor
 * struct host {
 *     action: () -> { id, label, code, blocks };   the action being edited
 *     actions: () -> action[];
 *     select: (id) -> void;
 *     apply: (blocks) -> void;                     store blocks and the code they compile to
 *     status: (message) -> void;
 *     enabled: () -> boolean;                      false for projects without editable logic
 * }
 */
export function install_blocks(host) {
    const stack = by_id('block-stack');
    const palette = by_id('block-palette');
    const search = by_id('block-search');

    /*
     * current() -> the blocks on screen, or null when the action is plain code
     */
    function current() {
        const action = host.action();
        return blocks_match(action.blocks, action.code) ? action.blocks : null;
    }

    /*
     * commit(blocks, focus) -> store the stack, then focus one card's first control
     */
    function commit(blocks, focus) {
        if (blocks.length > MAX_BLOCKS) {
            host.status('An action can have up to ' + MAX_BLOCKS + ' blocks.');
            return;
        }
        try {
            host.apply(blocks);
        } catch (error) {
            host.status(error.message);
            return;
        }
        const card = focus === undefined ? null : stack.children[focus];
        const control = card && card.querySelector('input, select, button');
        if (control) {
            control.focus();
        }
    }

    /*
     * insert(type, index) -> add one new block at a position
     */
    function insert(type, index) {
        const blocks = current();
        if (blocks === null) {
            host.status('This action is written as code. Choose Start with blocks first.');
            return;
        }
        const next = blocks.slice();
        next.splice(index, 0, new_block(type));
        commit(next, index);
        if (stack.children[index]) {
            stack.children[index].classList.add('is-new');
        }
        host.status(BLOCKS[type].label + ' added as step ' + (index + 1) + '.');
    }

    /*
     * field_control(field, block, index) -> labelled input for one block setting
     */
    function field_control(field, block, index) {
        const label = document.createElement('label');
        label.textContent = field.label;
        const control = document.createElement(field.kind === 'choice' ? 'select' : 'input');
        if (field.kind === 'choice') {
            for (const option of field.options) {
                control.add(new Option(option, option));
            }
        } else if (field.kind === 'number') {
            control.type = 'number';
            control.min = '1';
        }
        control.value = block[field.key];
        if (field.inserts) {
            control.title = 'You can use {text}, {input}, {date} and {time}.';
        }
        control.addEventListener('change', function () {
            const next = current().slice();
            next[index] = { ...next[index], [field.key]: control.value };
            const before = host.action().code;
            commit(next);
            if (host.action().code === before) {
                // The value was refused; the message says why, so keep what was typed.
                control.setAttribute('aria-invalid', 'true');
            }
        });
        label.append(control);
        return label;
    }

    /*
     * card(block, index, count) -> one step in the stack
     */
    function card(block, index, count) {
        const entry = BLOCKS[block.type];
        const item = document.createElement('li');
        item.className = 'block-card';
        item.dataset.group = entry.group;
        const head = document.createElement('div');
        head.className = 'block-head';
        const title = document.createElement('strong');
        title.textContent = entry.label;
        title.title = entry.hint;
        head.append(title);
        const name = entry.label + ', step ' + (index + 1);
        if (index > 0) {
            head.append(small_button('↑', 'Move up ' + name, function () { commit(moved(current(), index, index - 1), index - 1); }));
        }
        if (index < count - 1) {
            head.append(small_button('↓', 'Move down ' + name, function () { commit(moved(current(), index, index + 2), index + 1); }));
        }
        head.append(small_button('✕', 'Remove ' + name, function () {
            const next = current().slice();
            next.splice(index, 1);
            commit(next, Math.min(index, next.length - 1));
            host.status(entry.label + ' removed.');
        }));
        item.append(head);
        for (const field of entry.fields) {
            item.append(field_control(field, block, index));
        }
        make_draggable(item, 'block', index);
        return item;
    }

    /*
     * refresh_palette() -> show blocks whose name or hint matches the search
     */
    function refresh_palette() {
        const wanted = search.value.trim().toLowerCase();
        palette.replaceChildren();
        for (const [group, title] of Object.entries(BLOCK_GROUPS)) {
            const row = document.createElement('div');
            let common = false;
            row.className = 'lego-pills';
            row.setAttribute('role', 'group');
            row.setAttribute('aria-label', title);
            for (const [type, entry] of Object.entries(BLOCKS)) {
                if (entry.group !== group || !(entry.label + ' ' + entry.hint).toLowerCase().includes(wanted)) {
                    continue;
                }
                const chip = document.createElement('button');
                chip.type = 'button';
                chip.className = 'lego-chip block-chip' + (COMMON.includes(type) ? '' : ' rare');
                common = common || COMMON.includes(type);
                chip.dataset.group = group;
                chip.dataset.block = type;
                chip.textContent = entry.label;
                chip.title = entry.hint;
                chip.setAttribute('aria-label', 'Add block ' + entry.label);
                chip.addEventListener('click', function () {
                    const blocks = current();
                    insert(type, blocks === null ? 0 : blocks.length);
                });
                make_draggable(chip, 'new-block', type);
                row.append(chip);
            }
            if (row.children.length) {
                const label = document.createElement('small');
                label.textContent = title;
                label.classList.toggle('rare', !common);
                row.classList.toggle('rare', !common);
                palette.append(label, row);
            }
        }
        if (!palette.children.length) {
            palette.textContent = 'No matching blocks.';
        }
    }

    /*
     * refresh() -> draw the stack for the selected action
     */
    function refresh() {
        by_id('blocks').hidden = !host.enabled();
        const action = host.action();
        const tabs = by_id('block-actions');
        tabs.replaceChildren();
        const actions = host.actions();
        tabs.hidden = actions.length < 2;
        for (const item of actions) {
            const tab = document.createElement('button');
            tab.type = 'button';
            tab.textContent = item.label;
            tab.setAttribute('aria-label', 'Edit blocks for ' + item.label);
            tab.setAttribute('aria-pressed', String(item.id === action.id));
            tab.addEventListener('click', function () { host.select(item.id); });
            tabs.append(tab);
        }
        const blocks = current();
        by_id('block-code-note').hidden = blocks !== null;
        by_id('block-builder').hidden = blocks === null;
        by_id('block-restore').hidden = !Array.isArray(action.blocks);
        stack.replaceChildren();
        for (let i = 0; blocks !== null && i < blocks.length; i++) {
            stack.append(card(blocks[i], i, blocks.length));
        }
        by_id('block-empty').hidden = blocks === null || blocks.length > 0;
    }

    make_drop_list(stack, ['block', 'new-block'], function (piece, index) {
        if (piece.kind === 'new-block') {
            insert(piece.value, index);
        } else if (index !== piece.value && index !== piece.value + 1) {
            commit(moved(current(), piece.value, index));
            host.status('Moved to step ' + (index > piece.value ? index : index + 1) + '.');
        }
    });
    const ready = by_id('block-stacks');
    ready.add(new Option('Start from a ready-made stack…', ''));
    for (const [id, entry] of Object.entries(STACKS)) {
        ready.add(new Option(entry.label, id));
    }
    ready.addEventListener('change', function () {
        if (ready.value) {
            const entry = STACKS[ready.value];
            ready.value = '';
            commit(structuredClone(entry.blocks));
            host.status(entry.label + ' replaced these blocks. Undo brings them back.');
        }
    });
    palette.classList.add('few');
    by_id('block-all').addEventListener('click', function () { palette.classList.remove('few'); });
    search.addEventListener('input', function () {
        if (search.value) {
            palette.classList.remove('few');
        }
        refresh_palette();
    });
    by_id('block-start').addEventListener('click', function () { commit([]); });
    by_id('block-restore').addEventListener('click', function () { commit(host.action().blocks); });
    refresh_palette();
    return { refresh };
}
