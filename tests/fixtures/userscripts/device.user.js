// ==UserScript==
// @name         Moss device smoke fixture
// @match        http://127.0.0.1/*
// @grant        GM_device
// @noframes
// @strict
// ==/UserScript==

(async function () {
    'use strict';
    const state = document.createElement('output');
    document.body.append(state);
    const info = await GM_device.get();
    state.textContent = info ? [info.mode, screen.width, screen.height, navigator.maxTouchPoints].join(':') : 'desktop';
    for (const [label, run] of [
        ['Mobile portrait', function () { return GM_device.set('mobile'); }],
        ['Tablet landscape', function () { return GM_device.set('tablet', { orientation: 'landscape' }); }],
        ['Restore desktop', function () { return GM_device.clear(); }],
    ]) {
        const button = document.createElement('button');
        button.textContent = label;
        button.onclick = function () {
            run().catch(function (error) { state.textContent = error.message; });
        };
        document.body.append(button);
    }
})();
