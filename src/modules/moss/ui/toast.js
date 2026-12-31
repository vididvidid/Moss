'use strict';
/*
 * moss/ui/toast — toast(message, { type: 'info' | 'success' | 'error', timeout: 3000, position: 'bottom' | 'top' })
 * Returns { close }. Shortcuts: toast.success(message), toast.error(message).
 */
const core = require('moss/ui/core');

core.style('toast', [
    '.moss-layer-toasts { position: fixed; bottom: var(--space-4); left: 50%; transform: translateX(-50%); display: flex; flex-direction: column; gap: var(--space-2); align-items: center; }',
    '.moss-layer-toasts.top { bottom: auto; top: var(--space-4); }',
    '.toast { background: var(--bg); color: var(--fg); border: 1px solid var(--border); border-left: 4px solid var(--accent);',
    '  border-radius: var(--radius); box-shadow: var(--shadow); padding: var(--space-3) var(--space-4); max-width: min(360px, calc(100vw - 2 * var(--space-4)));',
    '  opacity: 0; transform: translateY(6px); transition: opacity .18s, transform .18s; }',
    '@media (prefers-reduced-motion: reduce) { .toast { transition: none; } }',
    '.toast.show { opacity: 1; transform: none; }',
    '.toast.success { border-left-color: #178453; } .toast.error { border-left-color: var(--danger); }',
].join('\n'));

/*
 * toast(message, opts) -> { close }
 */
function toast(message, opts) {
    const o = opts || {};
    const layer = core.layer('toasts');
    if (o.position === 'top') {
        layer.classList.add('top');
    }
    const el = core.h('div', { class: 'toast ' + (o.type || 'info'), role: 'status' }, message);
    layer.appendChild(el);
    requestAnimationFrame(function () {
        el.classList.add('show');
    });

    /*
     * close() — fade the toast out and remove it
     */
    function close() {
        el.classList.remove('show');
        setTimeout(function () {
            el.remove();
        }, 200);
    }

    if (o.timeout !== 0) {
        setTimeout(close, o.timeout || 3000);
    }
    return { close: close };
}

toast.success = function (message, opts) {
    return toast(message, Object.assign({}, opts, { type: 'success' }));
};
toast.error = function (message, opts) {
    return toast(message, Object.assign({}, opts, { type: 'error' }));
};

module.exports = toast;
