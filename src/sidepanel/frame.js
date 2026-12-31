'use strict';
/*
 * The sandboxed frame inside Moss's side panel: draws the HTML a script mirrors
 * (GM_sidePanel) and sends clicks and edits back as { id, type, value, checked }.
 * It has no extension powers, and it still strips anything that could run code
 * (scripts, on* attributes, javascript: links, frames, forms' actions).
 *
 * Redrawing keeps what the user is doing: the focused field (with what they are
 * typing and the caret) and every scroll position. Password fields arrive empty (a
 * script's runtime never copies their value into the HTML), so what was typed into
 * them is kept here and put back after each redraw.
 */

const secrets = {};   // data-moss-id of a password field -> what was typed into it

const DROP = ['SCRIPT', 'IFRAME', 'FRAME', 'OBJECT', 'EMBED', 'BASE', 'META', 'LINK', 'PORTAL'];

/*
 * clean(node) — remove what could run code from node and everything in it
 */
function clean(node) {
    const all = node.querySelectorAll('*');
    for (let i = 0; i < all.length; i++) {
        const el = all[i];
        if (DROP.indexOf(el.tagName.toUpperCase()) >= 0) {
            el.remove();
            continue;
        }
        for (const attr of Array.prototype.slice.call(el.attributes)) {
            const name = attr.name.toLowerCase();
            const value = attr.value.replace(/[\s\u0000-\u001f]/g, '').toLowerCase();
            const is_url = name === 'href' || name === 'src' || name === 'action' || name === 'formaction' || name === 'xlink:href';
            if (name.startsWith('on') || name === 'srcdoc' || (is_url && !/^(https?:|#|$)/.test(value))) {
                el.removeAttribute(attr.name);
            }
        }
    }
}

/*
 * remember(root) -> what to put back after a redraw: focus, caret, typed text, scrolls
 */
function remember(root) {
    const out = { focus: null, value: null, start: null, end: null, checked: null, scrolls: [] };
    const active = document.activeElement;
    if (active !== null && root.contains(active) && active.dataset.mossId) {
        out.focus = active.dataset.mossId;
        if ('value' in active && active.tagName !== 'BUTTON') {
            out.value = active.value;
            try {
                out.start = active.selectionStart;
                out.end = active.selectionEnd;
            } catch (e) {
                out.start = null;
            }
        }
    }
    const all = root.querySelectorAll('[data-moss-id]');
    for (let i = 0; i < all.length; i++) {
        if (all[i].scrollTop > 0 || all[i].scrollLeft > 0) {
            out.scrolls.push([all[i].dataset.mossId, all[i].scrollTop, all[i].scrollLeft]);
        }
    }
    return out;
}

/*
 * restore(root, kept) — put back what remember() saw
 */
function restore(root, kept) {
    for (const s of kept.scrolls) {
        const el = root.querySelector(`[data-moss-id="${s[0]}"]`);
        if (el !== null) {
            el.scrollTop = s[1];
            el.scrollLeft = s[2];
        }
    }
    if (kept.focus === null) {
        return;
    }
    const el = root.querySelector(`[data-moss-id="${kept.focus}"]`);
    if (el === null) {
        return;
    }
    if (kept.value !== null && el.type !== 'checkbox' && el.type !== 'radio' && el.tagName !== 'SELECT') {
        el.value = kept.value;
    }
    el.focus({ preventScroll: true });
    if (kept.start !== null) {
        try {
            el.setSelectionRange(kept.start, kept.end);
        } catch (e) {
            // not a text field
        }
    }
}

/*
 * draw(html) — show the script's HTML
 */
function draw(html) {
    const root = document.getElementById('root');
    const kept = remember(root);
    const fields = root.querySelectorAll('input[type="password"][data-moss-id]');
    for (let i = 0; i < fields.length; i++) {
        if (fields[i].value !== '') {
            secrets[fields[i].dataset.mossId] = fields[i].value;
        }
    }
    // A <template> parses without loading or running anything, so clean() sees it first.
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    clean(tpl.content);
    root.replaceChildren(tpl.content);
    for (const id of Object.keys(secrets)) {
        const field = root.querySelector(`[data-moss-id="${id}"]`);
        if (field === null || field.type !== 'password') {
            delete secrets[id]; // that view is gone
        } else if (field.value === '') {
            field.value = secrets[id];
        }
    }
    restore(root, kept);
}

/*
 * send(ev) — tell the script what was done
 */
function send(ev) {
    parent.postMessage({ moss_event: ev }, '*');
}

/*
 * id_of(el) -> the data-moss-id of el, or null
 */
function id_of(el) {
    return el !== null && el.dataset ? (el.dataset.mossId || null) : null;
}

document.addEventListener('click', function (event) {
    const link = event.target.closest('a[href]');
    if (link !== null) {
        event.preventDefault();
        if (/^https?:/i.test(link.getAttribute('href'))) {
            parent.postMessage({ moss_open: link.href }, '*');
        }
        return;
    }
    // Fields send "change" instead; a click on a label reaches its field the same way.
    if (event.target.closest('input, select, textarea, option, label') !== null) {
        return;
    }
    const target = event.target.closest('[data-moss-id]');
    if (target !== null) {
        send({ id: id_of(target), type: 'click' });
    }
}, true);

document.addEventListener('change', function (event) {
    const el = event.target;
    const id = id_of(el);
    if (id === null) {
        return;
    }
    if (el.type === 'checkbox' || el.type === 'radio') {
        send({ id: id, type: 'change', checked: el.checked });
    } else {
        send({ id: id, type: 'change', value: el.value });
    }
}, true);

document.addEventListener('submit', function (event) {
    event.preventDefault();
}, true);

window.addEventListener('message', function (event) {
    if (event.source !== parent || !event.data || typeof event.data.moss_html !== 'string') {
        return;
    }
    draw(event.data.moss_html);
});

parent.postMessage({ moss_ready: true }, '*');
