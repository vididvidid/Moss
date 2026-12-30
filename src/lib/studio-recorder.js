'use strict';

/*
 * mount_recorder(root, store, name) -> controls for recording and replaying clicks
 */
export function mount_recorder(root, store, name, preview = false) {
    const scope = location.origin + location.pathname;
    const key = 'studio_recording:' + scope;
    const heading = document.createElement('h1');
    heading.textContent = name;
    const controls = document.createElement('div');
    const record = document.createElement('button');
    record.textContent = 'Record';
    const play = document.createElement('button');
    play.textContent = 'Play';
    const stop = document.createElement('button');
    stop.textContent = 'Stop';
    const clear = document.createElement('button');
    clear.textContent = 'Clear';
    const output = document.createElement('output');
    output.setAttribute('role', 'status');
    const list = document.createElement('ol');
    list.setAttribute('aria-label', 'Recorded steps');
    controls.append(record, play, stop, clear);
    root.append(heading, controls, output, list);
    let mode = 'starting';
    let saved;
    let timer;
    let index = 0;
    let last = 0;
    let start_url = '';
    const excluded = 'input,textarea,select,[contenteditable],iframe,object,embed';

    /*
     * render(message) -> update action availability and the ordered step list
     */
    function render(message) {
        output.textContent = message;
        record.disabled = mode !== 'idle';
        play.disabled = mode !== 'idle' || !saved || !saved.steps.length;
        clear.disabled = play.disabled;
        stop.disabled = mode !== 'record' && mode !== 'play';
        list.replaceChildren();
        for (const step of saved ? saved.steps : []) {
            const row = document.createElement('li');
            row.textContent = 'Click at ' + step.x + ', ' + step.y + ' after ' + step.delay + ' ms';
            list.append(row);
        }
    }

    /*
     * finish(message) -> end active playback and clear scheduled clicks
     */
    function finish(message) {
        clearTimeout(timer);
        mode = 'idle';
        render(message);
    }

    /*
     * next_click() -> schedule and replay the next same-page step
     */
    function next_click() {
        if (index >= saved.steps.length) {
            finish('Playback complete.');
            return;
        }
        const step = saved.steps[index];
        timer = setTimeout(function () {
            if (mode !== 'play' || document.hidden || start_url !== location.href ||
                innerWidth !== saved.width || innerHeight !== saved.height) {
                finish('Playback stopped because the tab or viewport changed.');
                return;
            }
            const target = document.elementFromPoint(step.x, step.y);
            if (!(target instanceof HTMLElement) || target === root.getRootNode().host ||
                target.matches(excluded) || target.closest(excluded)) {
                finish('Playback stopped at an unsupported target.');
                return;
            }
            target.click();
            index++;
            if (mode === 'play') {
                next_click();
            }
        }, step.delay);
    }

    /*
     * stop_action() -> end recording or cancel playback immediately
     */
    async function stop_action() {
        if (mode === 'play') {
            finish('Playback stopped.');
        } else if (mode === 'record') {
            mode = 'saving';
            render('Saving recording…');
            try {
                await store.write(key, saved);
                finish('Recording saved.');
            } catch (error) {
                finish('Could not save this recording.');
            }
        }
    }

    if (preview) {
        output.textContent = 'Install the export to record and replay clicks on your chosen site.';
        for (const button of [record, play, stop, clear]) {
            button.disabled = true;
        }
        return;
    }
    window.addEventListener('click', function (event) {
        if (mode !== 'record' || !event.isTrusted || event.button !== 0 ||
            event.composedPath().includes(root.getRootNode().host) || root.contains(event.target) ||
            !(event.target instanceof HTMLElement) || event.target.closest(excluded)) {
            return;
        }
        if (start_url !== location.href || saved.width !== innerWidth || saved.height !== innerHeight) {
            void stop_action();
            return;
        }
        const now = performance.now();
        saved.steps.push({ x: Math.round(event.clientX), y: Math.round(event.clientY), delay: Math.min(5000, Math.round(now - last)) });
        last = now;
        render('Recording · ' + saved.steps.length + ' steps');
        if (saved.steps.length >= 50) {
            void stop_action();
        }
    }, true);

    window.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && (mode === 'record' || mode === 'play')) {
            void stop_action();
        }
    });

    record.onclick = function () {
        saved = { steps: [], width: innerWidth, height: innerHeight };
        last = performance.now();
        start_url = location.href;
        mode = 'record';
        render('Recording clicks. Press Escape or Stop to finish.');
    };
    play.onclick = function () {
        if (!saved || saved.width !== innerWidth || saved.height !== innerHeight) {
            render('Restore the recorded viewport size before playing.');
            return;
        }
        start_url = location.href;
        index = 0;
        mode = 'play';
        render('Playing clicks. Press Escape or Stop to cancel.');
        next_click();
    };
    stop.onclick = stop_action;
    clear.onclick = async function () {
        mode = 'saving';
        render('Clearing…');
        try {
            await store.remove(key);
            saved = null;
            finish('Recording cleared.');
        } catch (error) {
            finish('Could not clear this recording.');
        }
    };
    render('Loading…');
    store.read(key).then(function (value) {
        saved = value;
        finish(saved && saved.steps.length ? 'Ready to play.' : 'Record up to 50 clicks on this page.');
    }, function () {
        finish('Could not load a saved recording.');
    });
}
