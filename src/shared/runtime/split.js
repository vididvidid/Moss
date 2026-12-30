/* GM_split — open and manage a companion tab or window. */
(function () {
    'use strict';
    rt.api.GM_split = {
        open: function (url, options) { return rt.call('split.open', [url, options]); },
        isOpen: function (id) { return rt.call('split.is_open', [id]); },
        close: function (id) { return rt.call('split.close', [id]); },
        data: function () { return rt.call('split.data'); },
    };
})();
