/*
 * Feature: panel — show part of the script's page UI in Chrome's side panel:
 *     const side = GM_sidePanel.mirror(node, { title, on_show })
 *         node: an element or shadow root holding the UI (styles included); it is
 *         copied to the side panel whenever it changes, and clicks and edits made there
 *         are replayed on the real elements, so the script's own listeners run.
 *         on_show(shown) is called when the side panel starts or stops showing it.
 *     side.set_root(node)   mirror another node (the UI was rebuilt elsewhere)
 *     side.update()         send it now (after changing a field's value from code)
 *     side.open()  -> Promise; opens the side panel (Chrome may want a click on the
 *                     browser itself; the error says how)
 *     side.close() -> Promise<boolean>; closes it where Chrome allows (Chrome 141+)
 *     side.stop()           stop mirroring
 *     side.shown            true while the side panel shows it
 *     side.ready -> Promise<boolean>; settles once Moss has answered whether the side
 *                     panel shows it (draw an in-page UI only after, or it flashes)
 * GM.sidePanel is the same object. Elements get data-moss-id attributes: their place
 * in the tree ("m0.3.1"), used to find them again when an event comes back. A UI that
 * is rebuilt the same way gets the same ids, so the side panel keeps its scroll
 * position and the focused field across redraws.
 */
(function () {
    'use strict';
    const FIELDS = 'input, textarea, select, option';
    const state = { root: null, opts: {}, shown: false, timer: 0, observer: null, registered: false, handle: null };

    /*
     * tag_all(node, path) — give every element under node its place as data-moss-id
     */
    function tag_all(node, path) {
        const kids = node.children;
        for (let i = 0; i < kids.length; i++) {
            const id = `${path}${path === 'm' ? '' : '.'}${i}`;
            if (kids[i].getAttribute('data-moss-id') !== id) {
                kids[i].setAttribute('data-moss-id', id);
            }
            tag_all(kids[i], id);
        }
    }

    /*
     * copy_state(from, to) — write a field's live state into the copy's attributes
     */
    function copy_state(from, to) {
        if (from.tagName === 'OPTION') {
            if (from.selected) {
                to.setAttribute('selected', '');
            } else {
                to.removeAttribute('selected');
            }
        } else if (from.tagName === 'TEXTAREA') {
            to.textContent = from.value;
        } else if (from.tagName === 'INPUT') {
            if (from.type === 'checkbox' || from.type === 'radio') {
                if (from.checked) {
                    to.setAttribute('checked', '');
                } else {
                    to.removeAttribute('checked');
                }
            } else if (from.type !== 'password') {
                to.setAttribute('value', from.value);
            }
        }
        if (from.disabled) {
            to.setAttribute('disabled', '');
        }
    }

    /*
     * serialize(root) -> the HTML of root's content with every field's current state
     */
    function serialize(root) {
        tag_all(root, 'm');
        const box = document.createElement('div');
        for (const child of Array.prototype.slice.call(root.childNodes)) {
            box.append(child.cloneNode(true));
        }
        const live = root.querySelectorAll(FIELDS);
        const copies = box.querySelectorAll(FIELDS);
        for (let i = 0; i < live.length && i < copies.length; i++) {
            copy_state(live[i], copies[i]);
        }
        return box.innerHTML;
    }

    /*
     * send() — copy the UI to the side panel
     */
    function send() {
        state.timer = 0;
        if (!state.shown || state.root === null) {
            return;
        }
        rt.call('panel.render', [serialize(state.root)]).catch(rt.report);
    }

    /*
     * schedule() — send soon; many changes in a row are sent once
     */
    function schedule() {
        if (state.shown && state.timer === 0) {
            state.timer = setTimeout(send, 40);
        }
    }

    /*
     * watch(root) — follow every change of root
     */
    function watch(root) {
        if (state.observer !== null) {
            state.observer.disconnect();
        }
        state.root = root;
        if (root === null) {
            return;
        }
        state.observer = new MutationObserver(function (records) {
            for (const r of records) {
                if (r.type !== 'attributes' || r.attributeName !== 'data-moss-id') {
                    schedule();
                    return;
                }
            }
        });
        state.observer.observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
        schedule();
    }

    /*
     * set_shown(shown) — the side panel started or stopped showing this UI
     */
    function set_shown(shown) {
        if (state.shown === shown) {
            return;
        }
        state.shown = shown;
        if (state.handle !== null) {
            state.handle.shown = shown;
        }
        if (typeof state.opts.on_show === 'function') {
            try {
                state.opts.on_show(shown);
            } catch (e) {
                rt.report(e);
            }
        }
        schedule();
    }

    /*
     * replay(ev) — do on the real element what was done in the side panel. The events are not
     * "composed": they stay inside the script's shadow root, where the website can neither
     * see nor stop them.
     */
    function replay(ev) {
        if (state.root === null || !ev || !/^m\d+(\.\d+)*$/.test(String(ev.id))) {
            return;
        }
        const node = state.root.querySelector(`[data-moss-id="${ev.id}"]`);
        if (node === null) {
            return;
        }
        if (ev.type === 'click') {
            node.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
        } else if (ev.type === 'change' || ev.type === 'input') {
            if (ev.checked !== undefined && (node.type === 'checkbox' || node.type === 'radio')) {
                node.checked = !!ev.checked;
            } else if (ev.value !== undefined && 'value' in node) {
                node.value = String(ev.value);
            }
            node.dispatchEvent(new Event(ev.type, { bubbles: true }));
        }
        schedule(); // a handler may change state without touching the DOM
    }

    /*
     * register() -> Promise; tell the extension this tab has a panel
     */
    function register() {
        state.registered = true;
        return rt.call('panel.register', [state.opts.title || '']).then(function (shown) {
            set_shown(!!shown);
        });
    }

    rt.push.panel = function (msg) {
        set_shown(!!msg.shown);
    };
    rt.push.panel_event = function (msg) {
        replay(msg.event);
    };
    rt.resync.push(function () {
        if (state.registered) {
            register().catch(rt.report);
        }
    });

    /*
     * mirror(node, opts) -> the handle described above
     */
    function mirror(node, opts) {
        state.opts = opts || {};
        watch(node || null);
        state.handle = {
            shown: state.shown,
            ready: null,
            set_root: function (next) {
                watch(next || null);
            },
            update: function () {
                schedule();
            },
            open: function () {
                return rt.call('panel.open');
            },
            close: function () {
                return rt.call('panel.close');
            },
            stop: function () {
                state.registered = false;
                watch(null);
                set_shown(false);
                return rt.call('panel.unregister');
            },
        };
        state.handle.ready = register().then(function () {
            return state.shown;
        }, function (e) {
            rt.report(e);
            return false;
        });
        return state.handle;
    }

    const api = { mirror: mirror };
    rt.api.GM_sidePanel = api;
    rt.gm.sidePanel = api;
})();
