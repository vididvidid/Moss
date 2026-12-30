/* GM_device — use a phone or tablet viewport in the calling tab. */
(function () {
    'use strict';
    rt.api.GM_device = {
        get: function () { return rt.call('device.get'); },
        set: function (mode, options) { return rt.call('device.set', [mode, options]); },
        clear: function () { return rt.call('device.clear'); },
    };
})();
