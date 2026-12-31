// ==UserScript==
// @name         Moss companion smoke fixture
// @match        http://127.0.0.1/*
// @match        http://localhost/*
// @grant        GM_split
// @noframes
// @strict
// ==/UserScript==

(async function () {
    'use strict';
    const state = document.createElement('output');
    document.body.append(state);
    const data = await GM_split.data();
    state.textContent = data ? data.data.sample : 'No companion data';
    if (location.hostname !== '127.0.0.1') {
        return;
    }

    const launch = document.createElement('button');
    launch.textContent = 'Open companion';
    const stop = document.createElement('button');
    stop.textContent = 'Close companion';
    stop.disabled = true;
    const split = document.createElement('button');
    split.textContent = 'Open native split';
    document.body.append(launch, split, stop);
    /*
     * open(how) -> open a local fixture using the selected browser placement
     */
    async function open(how) {
        const destination = new URL('/smoke.html', location.href);
        destination.hostname = 'localhost';
        try {
            const opened = await GM_split.open(destination.href, { how, data: { sample: 'Handoff received' } });
            state.textContent = opened.how + ':' + await GM_split.isOpen(opened.id);
            stop.disabled = false;
            stop.onclick = async function () {
                await GM_split.close(opened.id);
                state.textContent = 'Closed:' + !await GM_split.isOpen(opened.id);
            };
        } catch (error) {
            state.textContent = error.message;
        }
    }
    launch.onclick = function () { void open('auto'); };
    split.onclick = function () { void open('split'); };
})();
