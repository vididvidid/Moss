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
    const wait = document.createElement('button');
    wait.textContent = 'Add pause';
    const ready = document.createElement('button');
    ready.textContent = 'Wait for page';
    const changed = document.createElement('button');
    changed.textContent = 'Wait for URL change';
    const undo = document.createElement('button');
    undo.textContent = 'Undo step edit';
    controls.append(record, play, stop, clear, wait, ready, changed, undo);
    root.append(heading, controls, output, list);
    let mode = 'starting';
    let saved;
    let timer;
    let index = 0;
    let last = 0;
    let start_url = '';
    let last_url = '';
    const history = [];
    const excluded = 'input,textarea,select,label,[contenteditable],[role="textbox"],iframe,object,embed';

    /*
     * render(message) -> update action availability and the ordered step list
     */
    function render(message) {
        output.textContent = message;
        record.disabled = mode !== 'idle';
        play.disabled = mode !== 'idle' || !saved || !saved.steps.length;
        clear.disabled = play.disabled;
        stop.disabled = mode !== 'record' && mode !== 'play';
        for (const action of [wait, ready, changed]) {
            action.disabled = mode !== 'idle' || !saved || saved.steps.length >= 50;
        }
        undo.disabled = mode !== 'idle' || !history.length;
        list.replaceChildren();
        const steps = saved ? saved.steps : [];
        for (let i = 0; i < steps.length; i++) {
            const step = steps[i];
            const row = document.createElement('li');
            if (step.type === 'pause') {
                row.textContent = 'Pause ' + step.delay + ' ms';
            } else if (step.type === 'ready') {
                row.textContent = 'Wait up to 5 seconds for page load';
            } else if (step.type === 'url') {
                row.textContent = 'Wait up to 5 seconds for an in-page URL change';
            } else {
                row.textContent = 'Click at ' + step.x + ', ' + step.y + ' after ' + step.delay + ' ms';
            }
            if (mode === 'idle') {
                for (const [label, offset] of [['Move up', -1], ['Move down', 1], ['Remove', 0]]) {
                    if (offset !== 0 && (i + offset < 0 || i + offset >= steps.length)) {
                        continue;
                    }
                    const control = document.createElement('button');
                    control.textContent = label;
                    control.setAttribute('aria-label', label + ' step ' + (i + 1));
                    control.addEventListener('click', function () {
                        const next = steps.slice();
                        next.splice(i, 1);
                        if (offset) {
                            next.splice(i + offset, 0, step);
                        }
                        void save_steps(next, true);
                    });
                    row.append(control);
                }
            }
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
     * save_steps(steps, remember) -> persist an edit or leave the last recording intact
     */
    async function save_steps(steps, remember) {
        const previous = saved;
        const next = { ...saved, steps };
        mode = 'saving';
        render('Saving…');
        try {
            await store.write(key, next);
            if (remember) {
                history.push(previous.steps);
                if (history.length > 20) {
                    history.shift();
                }
            } else {
                history.pop();
            }
            saved = next;
            finish('Recording updated.');
            undo.focus();
        } catch (error) {
            finish('Could not save this change.');
        }
    }

    /*
     * next_step() -> schedule and replay one step, polling wait conditions with a deadline
     */
    function next_step() {
        if (index >= saved.steps.length) {
            finish('Playback complete.');
            return;
        }
        const step = saved.steps[index];
        const deadline = performance.now() + 5000;

        /*
         * tick() -> check playback conditions and advance once
         */
        function tick() {
            if (mode !== 'play') {
                return;
            }
            if (document.hidden || innerWidth !== saved.width || innerHeight !== saved.height) {
                finish('Playback stopped because the tab or viewport changed.');
                return;
            }
            if (step.type === 'ready' || step.type === 'url') {
                const met = step.type === 'ready' ? document.readyState === 'complete' : location.href !== last_url;
                if (!met) {
                    if (performance.now() < deadline) {
                        timer = setTimeout(tick, 50);
                    } else {
                        finish('Wait timed out at step ' + (index + 1) + '.');
                    }
                    return;
                }
                start_url = location.href;
            } else if (location.href !== start_url) {
                finish('Playback stopped because the URL changed.');
                return;
            } else if (step.type !== 'pause') {
                const target = document.elementFromPoint(step.x, step.y);
                if (!(target instanceof HTMLElement) || target === root.getRootNode().host || target.closest(excluded)) {
                    finish('Playback stopped at an unsupported target.');
                    return;
                }
                last_url = location.href;
                target.click();
            }
            index++;
            if (mode === 'play') {
                next_step();
            }
        }

        timer = setTimeout(tick, step.delay || 0);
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
        for (const button of [record, play, stop, clear, wait, ready, changed, undo]) {
            button.disabled = true;
        }
        return;
    }
    window.addEventListener('click', function (event) {
        const target = event.composedPath()[0];
        if (mode !== 'record' || !event.isTrusted || event.button !== 0 ||
            event.composedPath().includes(root.getRootNode().host) || root.contains(event.target) ||
            !(target instanceof HTMLElement) || target.closest(excluded)) {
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
        history.length = 0;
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
        last_url = start_url;
        index = 0;
        mode = 'play';
        render('Playing clicks. Press Escape or Stop to cancel.');
        next_step();
    };
    stop.onclick = stop_action;
    clear.onclick = async function () {
        mode = 'saving';
        render('Clearing…');
        try {
            await store.remove(key);
            saved = null;
            history.length = 0;
            finish('Recording cleared.');
        } catch (error) {
            finish('Could not clear this recording.');
        }
    };
    for (const [button, type, delay] of [[wait, 'pause', 500], [ready, 'ready', 0], [changed, 'url', 0]]) {
        button.onclick = function () { void save_steps([...saved.steps, { type, delay }], true); };
    }
    undo.onclick = function () { void save_steps(history[history.length - 1], false); };
    render('Loading…');
    store.read(key).then(function (value) {
        saved = value;
        finish(saved && saved.steps.length ? 'Ready to play.' : 'Record up to 50 clicks on this page.');
    }, function () {
        finish('Could not load a saved recording.');
    });
}
