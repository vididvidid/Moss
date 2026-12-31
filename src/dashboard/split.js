'use strict';
/*
 * Grouped categories on one side and the open category on the other, as in a phone's
 * Settings. On a narrow screen the category slides over the list and Back returns to it.
 *
 * struct split_item { id: string; title: string; icon: string; color: string; note: string }
 * struct split_hit { id: string; title: string; note: string; focus: string }  focus: element id
 */
import { glyph } from '../lib/glyphs.js';
import { h } from '../workspace/common.js';

/*
 * tile(icon, color) -> the small coloured square in front of a row
 */
export function tile(icon, color) {
    const box = h('span', { class: 'tile', 'aria-hidden': 'true' }, glyph(icon));
    box.style.setProperty('--tile', color);
    return box;
}

/*
 * install_split(root, options) -> { show(id, focus), redraw() }
 *   options: { name, search_label, groups: [{ title, items: split_item[] }],
 *              render(id) -> node[], search(query) -> split_hit[] }
 */
export function install_split(root, options) {
    const search = h('input', { type: 'search', id: 'find-' + options.name, placeholder: options.search_label, 'aria-label': options.search_label });
    const list = h('div', { class: 'split-groups' });
    const back = h('a', { class: 'split-back', href: '#' + options.name }, glyph('previous'), options.title);
    const heading = h('h1', { tabindex: '-1' });
    const body = h('div', { class: 'split-body' });
    let open_id = null;

    /*
     * row(item, note) -> one category or search result
     */
    function row(item, title, note, focus) {
        return h('a', {
            class: 'list-row', href: '#' + options.name + '/' + item.id + (focus ? '/' + focus : ''),
            'aria-current': item.id === open_id && !focus ? 'page' : null,
        }, tile(item.icon, item.color), h('span', { class: 'row-text' }, h('strong', null, title), note ? h('small', null, note) : null),
        h('span', { class: 'chevron', 'aria-hidden': 'true' }));
    }

    /*
     * item_of(id) -> the category with that id, or null
     */
    function item_of(id) {
        for (const group of options.groups) {
            for (const item of group.items) {
                if (item.id === id) {
                    return item;
                }
            }
        }
        return null;
    }

    /*
     * redraw_list() — categories, or the matches while something is typed
     */
    function redraw_list() {
        const query = search.value.trim().toLowerCase();
        const nodes = [];
        if (query) {
            const rows = [];
            for (const hit of options.search(query)) {
                rows.push(row(item_of(hit.id), hit.title, hit.note, hit.focus));
            }
            nodes.push(rows.length ? h('div', { class: 'list-card' }, rows) : h('p', { class: 'hint split-none' }, 'Nothing found. Try another word.'));
        } else {
            for (const group of options.groups) {
                const rows = [];
                for (const item of group.items) {
                    rows.push(row(item, item.title, item.note, ''));
                }
                nodes.push(group.title ? h('h2', { class: 'list-title' }, group.title) : null, h('div', { class: 'list-card' }, rows));
            }
        }
        list.replaceChildren();
        for (const node of nodes) {
            if (node !== null) {
                list.append(node);
            }
        }
    }

    /*
     * redraw() — draw the open category again
     */
    function redraw() {
        body.replaceChildren(...options.render(open_id));
        redraw_list();
    }

    /*
     * show(id, focus) — open a category; no id shows the list (and the first category beside it)
     */
    function show(id, focus) {
        const chosen = item_of(id);
        root.classList.toggle('is-open', chosen !== null);
        open_id = chosen !== null ? id : options.groups[0].items[0].id;
        heading.textContent = item_of(open_id).title;
        redraw();
        root.querySelector('.split-detail').scrollTop = 0;
        const target = focus ? document.getElementById(focus) : null;
        if (target !== null) {
            target.scrollIntoView({ block: 'center' });
            target.focus();
        } else if (chosen !== null) {
            heading.focus({ preventScroll: true });
        }
    }

    search.addEventListener('input', redraw_list);
    root.classList.add('split');
    root.append(
        h('nav', { class: 'split-list', 'aria-label': options.title }, h('p', { class: 'split-title' }, options.title), search, list),
        h('section', { class: 'split-detail' }, back, heading, body));
    return { show, redraw };
}
