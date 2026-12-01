/*
 * Feature: device — show the script's tab as a phone or tablet (@grant GM_device):
 *     GM_device.set('mobile' | 'tablet' | 'desktop' | { width, height, scale, mobile, touch, ua }, opts)
 *         -> Promise<emulation | null>; opts: { orientation: 'portrait' | 'landscape', reload: true }
 *         The tab reloads (so the server sees the new user agent) unless reload is false.
 *     GM_device.get()   -> Promise<emulation | null>   null = the tab is shown as it is
 *     GM_device.clear(opts) -> Promise<boolean>         back to desktop (reloads too)
 * GM.device is the same object.
 */
(function () {
    'use strict';
    const g = globalThis;

    /*
     * set(spec, opts) -> Promise of the emulation now in force
     */
    function set(spec, opts) {
        const o = Object.assign({}, opts || {});
        o.view_w = g.innerWidth || 0;
        o.view_h = g.innerHeight || 0;
        return rt.call('device.set', [spec === undefined ? null : spec, o]);
    }

    const device = {
        set: set,
        get: function () {
            return rt.call('device.get');
        },
        clear: function (opts) {
            return rt.call('device.clear', [opts || {}]);
        },
    };
    rt.api.GM_device = device;
    rt.gm.device = device;
})();
