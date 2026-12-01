/*
 * Feature: split — open a page beside the script's tab and close it again:
 *     GM_split.open(url, opts) -> Promise<{ id, how }>
 *         opts: { data, side: 'right' | 'left', how: 'split' | 'window', size: 0.2..0.8 }
 *         how: Chrome's split view when it can (Chrome 155+), else a second window next
 *         to this one (size = its share of the old window, 0.5 by default).
 *     GM_split.close(id) -> Promise; id left out = the page this script runs in
 *     GM_split.data()    -> Promise<{ data, opener, how } | null>: in a page opened by
 *                           GM_split, what the opener handed it (same script only)
 *     GM_split.isOpen(id) -> Promise<boolean>
 * GM.split is the same object.
 */
(function () {
    'use strict';

    const split = {
        open: function (url, opts) {
            return rt.call('split.open', [String(url), opts || {}]);
        },
        close: function (id) {
            return rt.call('split.close', [id === undefined ? null : id]);
        },
        data: function () {
            return rt.call('split.data');
        },
        isOpen: function (id) {
            return rt.call('split.is_open', [id]);
        },
    };
    rt.api.GM_split = split;
    rt.gm.split = split;
})();
