'use strict';

export const PLACEMENT_META = {
    popup: {
        short: 'Popup',
        url: 'example.com/article',
        badge: 'Moss popup',
        page_title: 'Example Article',
        lead_title: '',
    },
    panel: {
        short: 'Sidebar',
        url: 'example.com/research',
        badge: 'Side panel',
        page_title: 'Reading alongside',
        lead_title: 'Side panel',
    },
    menu: {
        short: 'Right-click',
        url: 'example.com/notes',
        badge: 'Context menu',
        page_title: 'Right-click selection',
        lead_title: 'Right-click menu',
    },
    page: {
        short: 'On page',
        url: 'example.com/app',
        badge: 'On this page',
        page_title: 'Active website',
        lead_title: 'Floating on page',
    },
    options: {
        short: 'Settings',
        url: 'chrome://extensions/?options=moss',
        badge: 'Options',
        page_title: '',
        lead_title: 'Extension settings · Saved across views',
    },
    newtab: {
        short: 'New tab',
        url: 'chrome://newtab',
        badge: 'New tab',
        page_title: '',
        lead_title: 'New Tab · Replaces browser start page',
    },
    shortcut: {
        short: 'Shortcut',
        url: 'example.com/draft',
        badge: 'Shortcut',
        page_title: 'Selected text on page',
        lead_title: 'Keyboard shortcut',
    },
    toolbar: {
        short: 'Toolbar',
        url: 'example.com/page',
        badge: 'Toolbar click',
        page_title: 'Active browser tab',
        lead_title: 'Toolbar icon clicked',
    },
    alarm: {
        short: 'Schedule',
        url: 'background://service-worker',
        badge: 'Every 15m',
        page_title: '',
        lead_title: 'Scheduled background task · Every 15 min',
    },
};

/*
 * el(tag, class_name, text) -> non-focusable decorative element
 */
function el(tag, class_name, text) {
    const node = document.createElement(tag);
    if (class_name) {
        node.className = class_name;
    }
    if (text !== undefined) {
        node.textContent = text;
    }
    return node;
}

/*
 * render_preview_shell(nodes, options) — decorate the browser frame around #preview / #live-view
 */
export function render_preview_shell(nodes, options) {
    const place = options.place || 'popup';
    const meta = PLACEMENT_META[place] || PLACEMENT_META.popup;
    const name = options.name || 'Moss extension';
    const sample = (options.sample || 'hello moss').trim() || 'hello moss';

    if (nodes.frame) {
        nodes.frame.dataset.place = place;
    }

    if (nodes.chrome) {
        const dots = el('div', 'frame-dots');
        dots.append(el('span'), el('span'), el('span'));
        const url = el('div', 'frame-url', place === 'page' && options.scope ? options.scope : meta.url);
        const pill = el('div', 'frame-ext-pill' + (['popup', 'panel', 'toolbar'].includes(place) ? ' active' : ''));
        pill.append(el('span', 'frame-ext-dot'), el('span', '', meta.badge));
        nodes.chrome.replaceChildren(dots, url, pill);
    }

    if (nodes.webpage) {
        const show_page = Boolean(meta.page_title);
        nodes.webpage.hidden = !show_page;
        if (show_page) {
            const children = [
                el('div', 'mock-title', meta.page_title),
                el('div', 'mock-line mid'),
                el('div', 'mock-line short'),
            ];
            if (place === 'menu' || place === 'shortcut' || place === 'toolbar') {
                const sel = el('div', 'mock-selection');
                sel.append('Selected: ', el('mark', '', sample));
                children.push(sel);
            } else {
                children.push(el('div', 'mock-line'));
            }
            nodes.webpage.replaceChildren(...children);
        } else {
            nodes.webpage.replaceChildren();
        }
    }

    if (nodes.lead) {
        nodes.lead.replaceChildren();
        if (place === 'menu') {
            const head = el('div', 'ctx-menu-head');
            const copy_row = el('div', 'ctx-item');
            copy_row.append(el('span', '', 'Copy'), el('span', '', 'Ctrl+C'));
            const search_row = el('div', 'ctx-item');
            search_row.append(el('span', '', 'Search web'), el('span', '', ''));
            head.append(copy_row, search_row, el('div', 'ctx-sep'));
            nodes.lead.append(head);
        } else if (place === 'shortcut') {
            const bar = el('div', 'surface-bar');
            const kbd = el('span', 'kbd-pill', options.shortcut_key || 'Ctrl+Shift+Y');
            bar.append(el('span', '', meta.lead_title), kbd);
            nodes.lead.append(bar);
        } else if (meta.lead_title) {
            const bar = el('div', 'surface-bar');
            bar.append(el('span', '', place === 'panel' ? name : meta.lead_title), el('span', '', meta.badge));
            nodes.lead.append(bar);
        }
    }
}
