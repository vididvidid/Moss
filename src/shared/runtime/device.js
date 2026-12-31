/*
 * GM_device — show the calling tab as a phone or tablet, and use it with a real mouse,
 * finger and keyboard. Websites cannot tell such input from a person's (isTrusted is true).
 *     await GM_device.control(true)    take the tab; Chrome shows its debugging bar
 *     await GM_device.input([          one after another, in window pixels
 *         { type: 'click', x, y, button: 'left' | 'right', count: 1 | 2, hold_ms },
 *         { type: 'tap', x, y, hold_ms }, { type: 'key', key: 'Enter' }, { type: 'text', text }])
 *     await GM_device.control(false)   give it back
 */
(function () {
    'use strict';
    rt.api.GM_device = {
        get: function () { return rt.call('device.get'); },
        set: function (mode, options) { return rt.call('device.set', [mode, options]); },
        clear: function () { return rt.call('device.clear'); },
        control: function (on) { return rt.call('device.control', [!!on]); },
        input: function (events) { return rt.call('device.input', [events]); },
    };
})();
