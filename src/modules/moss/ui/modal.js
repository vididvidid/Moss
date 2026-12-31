'use strict';
/*
 * moss/ui/modal — dialogs that return promises.
 *     await modal({ title, body, actions: [{ label: 'OK', value: true, variant: 'primary' }] })
 *     await confirm('Delete it?')        → true / false
 *     await prompt('Name?', 'default')   → string / null
 *     await alert('Done')
 */
const core = require('moss/ui/core');
const button = require('moss/ui/button');

core.style('modal', [
    '.backdrop { position: fixed; inset: 0; background: #10101866; display: grid; place-items: center; }',
    '.modal { background: var(--bg); color: var(--fg); border: 1px solid var(--border); border-radius: var(--radius);',
    '  box-shadow: var(--shadow); width: min(440px, calc(100vw - 2 * var(--space-4))); max-height: 85vh; display: flex; flex-direction: column; }',
    '.modal h2 { font-size: 20px; font-weight: 600; letter-spacing: -.03em; margin: 0; padding: 16px 16px 0; }',
    '.modal-body { padding: var(--space-3) var(--space-4); overflow: auto; }',
    '.modal-actions { display: flex; gap: var(--space-2); justify-content: flex-end; padding: 0 16px 16px; flex-wrap: wrap; }',
    '.modal input.prompt { width: 100%; font: inherit; color: var(--fg); background: var(--bg); border: 1px solid var(--border);',
    '  border-radius: 12px; min-height: 44px; padding: 8px 12px; margin-top: 8px; }',
].join('\n'));

/*
 * modal(opts) -> Promise of the chosen action's value (dismiss_value on Escape / backdrop)
 *   opts: { title, body, actions: [{ label, value, variant }], dismiss_value }
 */
function modal(opts) {
    return new Promise(function (resolve) {
        const actions = opts.actions || [{ label: 'OK', value: true, variant: 'primary' }];
        const dismiss_value = opts.dismiss_value === undefined ? null : opts.dismiss_value;
        const layer = core.layer('modals');
        const root = core.root();
        const opener = root.activeElement || document.activeElement;
        let backdrop = null;

        /*
         * done(value) — close the dialog and resolve with value
         */
        function done(value) {
            document.removeEventListener('keydown', on_key, true);
            backdrop.remove();
            if (opener && opener.isConnected) {
                opener.focus();
            }
            resolve(value);
        }

        /*
         * on_key(event) — Escape dismisses and Tab stays within the active dialog
         */
        function on_key(event) {
            if (layer.lastElementChild !== backdrop) {
                return;
            }
            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                done(dismiss_value);
            } else if (event.key === 'Tab') {
                const controls = [];
                for (const control of dialog.querySelectorAll('a[href], button, input, select, textarea, [tabindex]')) {
                    if (control.tabIndex >= 0 && !control.matches(':disabled') && control.getClientRects().length > 0) {
                        controls.push(control);
                    }
                }
                const current = root.activeElement;
                const end = event.shiftKey ? controls[0] : controls[controls.length - 1];
                if (current === end || !controls.includes(current)) {
                    event.preventDefault();
                    const next = event.shiftKey ? controls[controls.length - 1] : controls[0];
                    (next || dialog).focus();
                }
            }
        }

        const buttons = [];
        for (const action of actions) {
            buttons.push(button(action.label, function () {
                done(typeof action.value === 'function' ? action.value() : action.value);
            }, { variant: action.variant }));
        }
        const dialog = core.h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': opts.title || 'Dialog', tabindex: -1 },
            opts.title ? core.h('h2', null, opts.title) : null,
            core.h('div', { class: 'modal-body' }, opts.body),
            core.h('div', { class: 'modal-actions' }, buttons));
        backdrop = core.h('div', {
            class: 'backdrop',
            on_click: function (event) {
                if (event.target === backdrop) {
                    done(dismiss_value);
                }
            },
        }, dialog);

        document.addEventListener('keydown', on_key, true);
        layer.appendChild(backdrop);
        const focus = backdrop.querySelector('input, textarea, select') || buttons[buttons.length - 1];
        if (focus) {
            focus.focus();
        } else {
            dialog.focus();
        }
    });
}

/*
 * alert(message, opts) -> Promise, resolved when dismissed
 */
function alert(message, opts) {
    return modal({ title: opts && opts.title, body: message }).then(function () {});
}

/*
 * confirm(message, opts) -> Promise<boolean>
 *   opts: { title, ok_label, cancel_label, danger }
 */
function confirm(message, opts) {
    const o = opts || {};
    return modal({
        title: o.title,
        body: message,
        dismiss_value: false,
        actions: [
            { label: o.cancel_label || 'Cancel', value: false },
            { label: o.ok_label || 'OK', value: true, variant: o.danger ? 'danger' : 'primary' },
        ],
    });
}

/*
 * prompt(message, value, opts) -> Promise<string | null>
 *   opts: { title, ok_label }
 */
function prompt(message, value, opts) {
    const o = opts || {};
    const input = core.h('input', { class: 'prompt', value: value === null || value === undefined ? '' : String(value) });
    input.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') {
            input.closest('.modal').querySelector('.btn.primary').click();
        }
    });
    return modal({
        title: o.title,
        body: [message, input],
        actions: [
            { label: 'Cancel', value: null },
            { label: o.ok_label || 'OK', value: function () { return input.value; }, variant: 'primary' },
        ],
    });
}

exports.modal = modal;
exports.alert = alert;
exports.confirm = confirm;
exports.prompt = prompt;
