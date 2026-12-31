'use strict';

/*
 * mount_recorder(root, store, name) -> controls for recording and replaying clicks
 */
export function mount_recorder(root, store, name, preview = false, panel = false, before_step = null, automation = {}) {
    const scope = location.origin + location.pathname;
    const key = 'studio_recording:' + scope;
    const heading = document.createElement('h1');
    heading.textContent = name;
    const controls = document.createElement('div');
    controls.className = 'recorder-controls';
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
    const next_url = document.createElement('input');
    next_url.type = 'url';
    next_url.placeholder = location.origin + '/next';
    const next_label = document.createElement('label');
    next_label.textContent = 'Next page URL';
    next_label.append(next_url);
    const navigation = document.createElement('button');
    navigation.textContent = 'Wait for next page';
    const undo = document.createElement('button');
    undo.textContent = 'Undo step edit';
    controls.append(record, play, stop, clear);
    const more = document.createElement('details');
    const more_title = document.createElement('summary');
    more_title.textContent = 'More steps';
    const more_controls = document.createElement('div');
    more_controls.className = 'recorder-controls recorder-more';
    more_controls.append(wait, ready, changed, next_label, navigation, undo);
    more.append(more_title, more_controls);
    const device_picker = document.createElement('select');
    device_picker.setAttribute('aria-label', 'Recorder device');
    for (const [value, label] of [['desktop', 'Desktop'], ['mobile', 'Mobile'], ['tablet', 'Tablet']]) {
        device_picker.add(new Option(label, value));
    }
    const orientation = document.createElement('select');
    orientation.setAttribute('aria-label', 'Recorder orientation');
    orientation.add(new Option('Portrait', 'portrait'));
    orientation.add(new Option('Landscape', 'landscape'));
    const change_device = document.createElement('button');
    change_device.textContent = 'Apply device';
    if (automation.device) {
        controls.append(device_picker, orientation, change_device);
    }
    const add_companion = document.createElement('button');
    add_companion.textContent = 'Add companion step';
    const prepare_companion = document.createElement('button');
    prepare_companion.textContent = 'Open companion to record';
    const close_companion = document.createElement('button');
    close_companion.textContent = 'Close companion';
    const is_companion = automation.companion && location.href === automation.companion;
    if (automation.companion && !is_companion) {
        const destination = document.createElement('p');
        destination.textContent = 'Companion: ' + automation.companion + (automation.note ? ' · Shared note: ' + automation.note : ' · No note shared');
        controls.append(destination, prepare_companion, close_companion, add_companion);
    }
    root.append(heading, controls, output, list, more);
    let mode = 'starting';
    let saved;
    let playback;
    let timer;
    let index = 0;
    let last = 0;
    let start_url = '';
    let last_url = '';
    const history = [];
    let companion_id = null;
    let companion_mode = '';
    let child_job = null;
    let companion_result = '';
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
        for (const action of [wait, ready, changed, next_url, navigation]) {
            action.disabled = mode !== 'idle' || !saved || saved.steps.length >= 50;
        }
        add_companion.disabled = mode !== 'idle' || !saved || saved.steps.length >= 50;
        prepare_companion.disabled = mode !== 'idle' || companion_id !== null;
        close_companion.disabled = mode !== 'idle' || companion_id === null;
        for (const field of [device_picker, orientation, change_device]) {
            field.disabled = mode !== 'idle';
        }
        undo.disabled = mode !== 'idle' || !history.length;
        list.replaceChildren();
        const steps = saved ? saved.steps : [];
        for (let i = 0; i < steps.length; i++) {
            const step = steps[i];
            const row = document.createElement('li');
            if (step.type === 'pause') {
                row.textContent = 'Pause ' + step.delay + ' ms';
            } else if (step.type === 'companion') {
                row.textContent = 'Play the recording at ' + automation.companion;
            } else if (step.type === 'ready') {
                row.textContent = 'Wait up to 5 seconds for page load';
            } else if (step.type === 'navigation') {
                row.textContent = 'Wait for ' + step.target;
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
        playback = null;
        if (child_job) {
            child_job = null;
            void job_request('companion.finish', { ok: message === 'Playback complete.', text: message }).catch(function () {});
        }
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
     * job_request(verb, job) -> send the continuation operation from this tab
     */
    async function job_request(verb, extra = {}) {
        if (store.job) {
            return store.job(verb, extra); // inside Moss there is no worker of its own
        }
        const response = await chrome.runtime.sendMessage({ kind: 'studio-recorder-job', verb, ...extra });
        if (!response || response.error) {
            throw new Error(response ? response.error : 'Could not reach the recorder worker.');
        }
        return response.job;
    }

    /*
     * close_owned_companion() -> clear the handle and close its tab if still open
     */
    async function close_owned_companion() {
        const id = companion_id;
        companion_id = null;
        companion_mode = '';
        if (id !== null) {
            await job_request('companion.close', { id });
        }
    }

    /*
     * run_companion() -> await the assigned recording, with bounded polling and cleanup
     */
    async function run_companion() {
        if (companion_id !== null) {
            throw new Error('Close the preparation window before playing.');
        }
        const opened = await job_request('companion.open', { setup: false });
        companion_id = opened.id;
        companion_mode = opened.how === 'window' ? 'companion window' : 'native split';
        output.textContent = 'Waiting for the ' + companion_mode + '…';
        try {
            const until = performance.now() + 15000;
            while (mode === 'play' && performance.now() < until) {
                const state = await job_request('companion.status', { id: opened.id });
                if (state.state === 'done') {
                    return state.text;
                }
                if (state.state === 'failed' || state.state === 'closed') {
                    throw new Error(state.text || 'The companion was closed before finishing.');
                }
                await new Promise(function (resolve) { setTimeout(resolve, 150); });
            }
            if (mode === 'play') {
                throw new Error('The companion recording timed out.');
            }
            return '';
        } finally {
            if (companion_id === opened.id) {
                await close_owned_companion();
            }
        }
    }

    /*
     * next_step() -> schedule and replay one step, polling wait conditions with a deadline
     */
    function next_step() {
        if (index >= playback.steps.length) {
            finish('Playback complete.');
            return;
        }
        const step = playback.steps[index];
        const deadline = performance.now() + 5000;

        /*
         * tick() -> check playback conditions and advance once
         */
        async function tick() {
            if (mode !== 'play') {
                return;
            }
            if (document.hidden || innerWidth !== playback.width || innerHeight !== playback.height) {
                void job_request('cancel').catch(function () {});
                finish('Playback stopped because the tab or viewport changed.');
                return;
            }
            if (step.type === 'navigation') {
                if (location.href === step.target) {
                    try {
                        await job_request('cancel');
                    } catch (error) {
                        finish(error.message);
                        return;
                    }
                    start_url = location.href;
                } else if (performance.now() < deadline) {
                    timer = setTimeout(tick, 50);
                    return;
                } else {
                    void job_request('cancel').catch(function () {});
                    finish('Page transition timed out.');
                    return;
                }
            } else if (step.type === 'ready' || step.type === 'url') {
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
            } else if (step.type === 'companion') {
                try {
                    if (!automation.companion || is_companion) {
                        throw new Error('Configure a companion on the main recording first.');
                    }
                    companion_result = await run_companion();
                    if (mode !== 'play') {
                        return;
                    }
                } catch (error) {
                    if (mode === 'play') {
                        finish(error.message);
                    }
                    return;
                }
            } else if (step.type !== 'pause') {
                const target = document.elementFromPoint(step.x, step.y);
                if (!(target instanceof HTMLElement) || target === root.getRootNode().host || target.closest(excluded)) {
                    finish('Playback stopped at an unsupported target.');
                    return;
                }
                if (before_step) {
                    try {
                        const allow = await before_step({ text: JSON.stringify({ step: index + 1, x: step.x, y: step.y, note: child_job ? child_job.note : '', companion_result }) });
                        if (mode !== 'play') {
                            return;
                        }
                        if (allow === false) {
                            finish('The action stopped playback before step ' + (index + 1) + '.');
                            return;
                        }
                        if (document.hidden || location.href !== start_url || !target.isConnected) {
                            finish('Playback stopped because the target changed.');
                            return;
                        }
                    } catch (error) {
                        finish('Playback action failed: ' + error.message);
                        return;
                    }
                }
                const following = playback.steps[index + 1];
                if (following && following.type === 'navigation') {
                    try {
                        if (child_job) {
                            finish('A companion recording must stay on its assigned page.');
                            return;
                        }
                        await job_request('arm', { job: { ...playback, target: following.target, index: index + 2 } });
                    } catch (error) {
                        finish(error.message);
                        return;
                    }
                    if (mode !== 'play' || document.hidden || location.href !== start_url) {
                        await job_request('cancel').catch(function () {});
                        return;
                    }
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
            await job_request('cancel').catch(function () {});
            await close_owned_companion().catch(function () {});
            render('Playback stopped.');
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
        output.textContent = 'Record and replay clicks on the website itself.';
        for (const button of [record, play, stop, clear, wait, ready, changed, next_url, navigation, undo, device_picker, orientation, change_device, add_companion, prepare_companion, close_companion]) {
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
        for (let i = 0; i < saved.steps.length; i++) {
            if (saved.steps[i].type === 'navigation' && (i === 0 || !Object.hasOwn(saved.steps[i - 1], 'x'))) {
                render('A full-page wait must follow the click that opens its destination.');
                return;
            }
        }
        start_url = location.href;
        last_url = start_url;
        index = 0;
        companion_result = '';
        playback = saved;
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
    navigation.onclick = function () {
        try {
            const target = new URL(next_url.value, location.href);
            if (!next_url.value || target.origin !== location.origin || target.href === location.href ||
                !saved.steps.length || !Object.hasOwn(saved.steps[saved.steps.length - 1], 'x')) {
                throw new Error('Add a different URL on this site immediately after a recorded click.');
            }
            void save_steps([...saved.steps, { type: 'navigation', target: target.href }], true);
        } catch (error) {
            render(error.message);
        }
    };
    undo.onclick = function () { void save_steps(history[history.length - 1], false); };
    if (panel) {
        const commands = new Map([['record', record], ['play', play], ['stop', stop]]);
        chrome.runtime.onMessage.addListener(function (message, sender, respond) {
            if (sender.id !== chrome.runtime.id || sender.url !== chrome.runtime.getURL('panel.html') ||
                !message || message.kind !== 'studio-recorder-panel' || !commands.has(message.command)) {
                return false;
            }
            const button = commands.get(message.command);
            const ok = !button.disabled;
            if (ok) {
                button.click();
            }
            respond({ ok, message: output.textContent });
            return false;
        });
    }
    change_device.onclick = async function () {
        mode = 'saving';
        render('Switching device view…');
        try {
            await job_request(device_picker.value === 'desktop' ? 'device.clear' : 'device.set', {
                device: device_picker.value, orientation: orientation.value,
            });
            finish('Device view set.');
        } catch (error) {
            finish(error.message);
        }
    };
    prepare_companion.onclick = async function () {
        mode = 'saving';
        render('Opening the companion…');
        try {
            const opened = await job_request('companion.open', { setup: true });
            companion_id = opened.id;
            finish(opened.how === 'window' ? 'Companion window opened for recording.' : 'Native split opened for recording.');
        } catch (error) {
            finish(error.message);
        }
    };
    close_companion.onclick = async function () {
        try {
            await close_owned_companion();
            finish('Companion closed.');
        } catch (error) {
            finish(error.message);
        }
    };
    add_companion.onclick = function () { void save_steps([...saved.steps, { type: 'companion' }], true); };
    render('Loading…');
    const device = automation.device ? job_request('device.get') : Promise.resolve(null);
    const companion = is_companion ? job_request('companion.take') : Promise.resolve(null);
    Promise.all([store.read(key), job_request('take'), device, companion]).then(function ([value, job, view, request]) {
        saved = value;
        if (view) {
            device_picker.value = view.mode;
            orientation.value = view.width > view.height ? 'landscape' : 'portrait';
        }
        if (request) {
            child_job = request;
            if (!saved || !saved.steps.length || saved.width !== innerWidth || saved.height !== innerHeight) {
                finish('Record this companion at the same viewport size before playing it.');
                return;
            }
            play.onclick();
            return;
        }
        if (job && job.width === innerWidth && job.height === innerHeight && !document.hidden) {
            playback = job;
            start_url = location.href;
            last_url = start_url;
            index = job.index;
            mode = 'play';
            render('Continuing on the configured page.');
            next_step();
            return;
        }
        finish(saved && saved.steps.length ? 'Ready to play.' : 'Record up to 50 clicks on this page.');
    }, function () {
        finish('Could not load a saved recording.');
    });
}
