'use strict';
/*
 * moss/ui/screen — a whole screen of its own over the page, for games, boards and dashboards.
 *     const s = screen({ title: 'Snake', body: node, on_key: function (event) { ... }, on_close: stop });
 *     s.close();
 * Keys pressed in it do not reach the website. Escape and the button in the corner close it.
 */
const core = require('moss/ui/core');
const button = require('moss/ui/button');

core.style('screen', [
    '.screen { position: fixed; inset: 0; display: flex; flex-direction: column; background: var(--bg); color: var(--fg); outline: none; }',
    '.screen-head { display: flex; align-items: center; gap: 8px; padding: 8px 16px; font-weight: 600; }',
    '.screen-head .title { flex: 1; }',
    '.screen-body { flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: safe center; gap: var(--space-4); padding: var(--space-4); overflow: auto; }',
].join('\n'));

const PAGE_KEYS = [' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']; // these would scroll

/*
 * screen(opts) -> { el, body, close }
 *   opts: { title, body, on_key(event), on_close }; on_key gets keydown and keyup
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
        page.style.overflow = overflow;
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
    const el = core.h('div', { class: 'screen', role: 'dialog', 'aria-modal': 'true', 'aria-label': opts.title || 'Screen', tabindex: -1, on_keydown: on_key, on_keyup: on_key },
        core.h('div', { class: 'screen-head' }, core.h('span', { class: 'title' }, opts.title || ''), leave), body);
    page.style.overflow = 'hidden';
    core.layer('screens').appendChild(el);
    el.focus();
    return { el, body, close };
}

module.exports = screen;
