'use strict';
/*
 * The Guide: topics written in guide.html, listed the same way as Settings.
 */
import { h, $, app } from '../workspace/common.js';
import { COMMANDS, keymap } from './editor_keys.js';
import { highlight } from './highlight.js';
import { install_split } from './split.js';

/*
 * color_docs() — syntax-colour the code samples in Docs (once)
 */
function color_docs() {
    for (const pre of document.querySelectorAll('.docs pre:not(.colored)')) {
        pre.innerHTML = highlight(pre.textContent);
        pre.classList.add('colored');
    }
}

/*
 * render_key_docs() — the "Editor shortcuts" table in Docs, from the live key map
 */
function render_key_docs() {
    const result = keymap(app.settings['editor.keys']);
    const keys_of = {};
    for (const key of Object.keys(result.map)) {
        const name = result.map[key];
        keys_of[name] = (keys_of[name] || []).concat(key);
    }
    const rows = [h('tr', null, h('th', null, 'Command'), h('th', null, 'Name for custom shortcuts'), h('th', null, 'Keys'))];
    for (const name of Object.keys(COMMANDS)) {
        rows.push(h('tr', null, h('td', null, COMMANDS[name].label), h('td', null, h('code', null, name)),
            h('td', null, (keys_of[name] || ['—']).join(', '))));
    }
    const nodes = [h('table', null, rows)];
    if (result.errors.length > 0) {
        nodes.push(h('p', { class: 'error' }, `Ignored custom shortcut lines: ${result.errors.join(' | ')}`));
    }
    if ($('keys-doc')) {
        $('keys-doc').replaceChildren(...nodes);
    }
}

/*
 * read_topics(page) -> { groups, topics } from the guide's markup
 */
function read_topics(page) {
    const groups = [];
    const topics = new Map();
    for (const section of page.querySelectorAll('section')) {
        const items = [];
        for (const article of section.querySelectorAll('article')) {
            const data = article.dataset;
            items.push({ id: article.id, title: data.title, icon: data.icon, color: data.color, note: '' });
            topics.set(article.id, { title: data.title, node: article });
        }
        groups.push({ title: section.dataset.title, items });
    }
    return { groups, topics };
}

/*
 * install_guide(root) -> the guide view
 */
export async function install_guide(root) {
    const response = await fetch(new URL('guide.html', import.meta.url));
    const page = new DOMParser().parseFromString(await response.text(), 'text/html');
    const { groups, topics } = read_topics(page);
    root.classList.add('docs');
    return install_split(root, {
        name: 'guide', title: 'Guide', search_label: 'Search the guide', groups,
        render: function (id) {
            const copy = h('div', { class: 'topic' });
            for (const child of topics.get(id).node.childNodes) {
                copy.append(document.importNode(child, true));
            }
            queueMicrotask(function () {
                render_key_docs();
                color_docs();
            });
            return [copy];
        },
        search: function (query) {
            const hits = [];
            for (const [id, topic] of topics) {
                const text = topic.node.textContent.replace(/\s+/g, ' ');
                const at = text.toLowerCase().indexOf(query);
                if (at >= 0 || topic.title.toLowerCase().includes(query)) {
                    hits.push({ id, title: topic.title, note: at >= 0 ? '…' + text.slice(Math.max(0, at - 24), at + 48) + '…' : '', focus: '' });
                }
            }
            return hits;
        },
    });
}
