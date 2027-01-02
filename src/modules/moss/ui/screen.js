'use strict';
/*
 * moss/ui/screen — room for games, boards and dashboards: the whole page, or a window on it.
 *     const s = screen({ title: 'Snake', body: node, on_key: function (event) { ... }, on_close: stop });
 *     s.close();
 *     screen({ title: 'Snake', body: node, window: true });   floats, and the website stays usable
 *     screen.button('Play Snake', play);                      a button on the website that opens it
 * Keys pressed in it do not reach the website. Escape and the button in the corner close it.
 */
const core = require('moss/ui/core');
const button = require('moss/ui/button');

core.style('screen', [
    '.screen { position: fixed; inset: 0; display: flex; flex-direction: column; background: var(--bg); color: var(--fg); outline: none; }',
    '.screen.window { inset: auto; width: min(600px, calc(100vw - 32px)); height: min(720px, calc(100vh - 32px)); min-width: 240px; min-height: 160px; overflow: hidden; resize: both;',
    '  border: 1px solid var(--border); border-radius: var(--radius); box-shadow: 0 24px 64px #0006; }',
    '.screen-head { display: flex; align-items: center; gap: 8px; padding: 8px 16px; font-weight: 600; }',
    '.window .screen-head { cursor: move; user-select: none; touch-action: none; }',
    '.screen-head .title { flex: 1; }',
    '.screen-body { flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: safe center; gap: var(--space-4); padding: var(--space-4); overflow: auto; }',
    // Above the bars that many websites keep at the bottom.
    '.screen-open { position: fixed; right: 16px; bottom: 96px; }',
    '.screen-open .btn { border-radius: 999px; box-shadow: var(--shadow); }',
].join('\n'));

const PAGE_KEYS = [' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']; // these would scroll
const places = []; // the buttons on the website
let open_screens = 0;

/*
 * count(change) — a screen opened or closed: the buttons step aside while one is open
 */
function count(change) {
    open_screens += change;
    for (const place of places) {
        place.hidden = open_screens > 0;
    }
}

/*
 * hold(el, head) — move a window by its title bar, and keep that bar within reach
 */
function hold(el, head) {
    const box = el.getBoundingClientRect();
    el.style.left = Math.max(0, (innerWidth - box.width) / 2) + 'px';
    el.style.top = Math.max(0, (innerHeight - box.height) / 2) + 'px';
    head.addEventListener('pointerdown', function (event) {
        if (event.target.closest('button')) {
            return;
        }
        const x = event.clientX - el.offsetLeft;
        const y = event.clientY - el.offsetTop;
        head.setPointerCapture(event.pointerId);
        head.onpointermove = function (now) {
            el.style.left = Math.min(Math.max(80 - el.offsetWidth, now.clientX - x), innerWidth - 80) + 'px';
            el.style.top = Math.min(Math.max(0, now.clientY - y), innerHeight - 48) + 'px';
        };
        head.onlostpointercapture = function () { head.onpointermove = null; };
    });
}

/*
 * screen(opts) -> { el, body, close }
 *   opts: { title, body, window, on_key(event), on_close }; on_key gets keydown and keyup
 */
function screen(opts) {
    const body = core.h('div', { class: 'screen-body' }, opts.body);
    const page = document.documentElement;
    const overflow = page.style.overflow;

    /*
     * close() — back to the website
     */
    function close() {
        if (!el.isConnected) {
            return;
        }
        el.remove();
        if (!opts.window) {
            page.style.overflow = overflow;
        }
        count(-1);
        if (opts.on_close) {
            opts.on_close();
        }
    }

    /*
     * on_key(event) — keys belong to this screen, not to the page under it
     */
    function on_key(event) {
        event.stopPropagation();
        const typing = event.target.matches('input, textarea, select');
        if (event.key === 'Escape' && event.type === 'keydown') {
            close();
        } else if (!typing) {
            if (PAGE_KEYS.includes(event.key) && !(event.key === ' ' && event.target.matches('button'))) {
                event.preventDefault();
            }
            if (opts.on_key) {
                opts.on_key(event);
            }
        }
    }

    const leave = button('×', close, { variant: 'ghost', title: 'Close' });
    leave.setAttribute('aria-label', 'Close');
    const head = core.h('div', { class: 'screen-head' }, core.h('span', { class: 'title' }, opts.title || ''), leave);
    const el = core.h('div', { class: 'screen' + (opts.window ? ' window' : ''), role: 'dialog', 'aria-modal': opts.window ? null : 'true', 'aria-label': opts.title || 'Screen', tabindex: -1, on_keydown: on_key, on_keyup: on_key },
        head, body);
    core.layer('screens').appendChild(el);
    count(1);
    if (opts.window) {
        hold(el, head);
    } else {
        page.style.overflow = 'hidden';
    }
    el.focus();
    return { el, body, close };
}

/*
 * screen.button(label, open) -> { remove }: a button on the website. open() shows a screen
 */
screen.button = function (label, open) {
    if (window.top !== window && !api.moss_preview) {
        return { remove: function () {} }; // once for a page, not in every frame of it
    }
    const place = core.h('div', { class: 'screen-open' }, button(label, open, { variant: 'primary' }));
    places.push(place);
    place.hidden = open_screens > 0;
    core.layer('screens').appendChild(place);
    return { remove: function () { place.remove(); } };
};

module.exports = screen;
