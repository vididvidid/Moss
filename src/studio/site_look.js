'use strict';
/*
 * The preview of an extension that changes a website: a still copy of that website, with the
 * extension's design on it. What the extension adds, such as a button or a game, runs in a
 * see-through page on top (look_run.js). Before and After compare the two.
 */
import { plan } from '../lib/bundler.js';
import { styles_in } from '../lib/live_check.js';
import { copy_page, look_only, still_page } from '../lib/site_snapshot.js';
import { sources_create } from '../lib/sources.js';

const SETTLE = 500; // wait this long after the last change to the code before it runs again

/*
 * make(tag, details, children) -> a new element
 */
function make(tag, details, children) {
    const element = Object.assign(document.createElement(tag), details);
    element.append(...(children || []));
    return element;
}

/*
 * loaded(tab_id) — wait until the tab has loaded, at most 20 seconds
 */
async function loaded(tab_id) {
    for (let i = 0; i < 100; i++) {
        if ((await chrome.tabs.get(tab_id)).status === 'complete') {
            return;
        }
        await new Promise(function (resolve) { setTimeout(resolve, 200); });
    }
}

/*
 * make_look(root) -> { show(site), set_code(code), clear() }, drawn in root
 * struct site {
 *     tab_id: number;     an open tab of the website, or 0 when there is none
 *     address: string;    where to find it then, or ''
 *     code: string;       the extension, or '' to show the website as it is
 * }
 */
export function make_look(root) {
    const before = make('button', { type: 'button', textContent: 'Before' });
    const after = make('button', { type: 'button', textContent: 'After' });
    const compare = make('div', { className: 'segments' }, [before, after]);
    compare.setAttribute('role', 'group');
    compare.setAttribute('aria-label', 'Compare the design');
    const name = make('span', { className: 'look-name' });
    const again = make('button', { type: 'button', className: 'btn ghost', textContent: 'Update', title: 'Copy the website again as it is now' });
    const frame = make('iframe', { title: 'The website with your design', tabIndex: -1 });
    frame.setAttribute('sandbox', 'allow-same-origin'); // no scripts
    frame.setAttribute('referrerpolicy', 'no-referrer');
    frame.className = 'look-copy';
    const layer = make('iframe', { title: 'What your extension adds', className: 'look-layer is-idle' });
    layer.setAttribute('sandbox', 'allow-scripts'); // and nothing else: nobody has agreed to this code yet
    const view = make('div', { className: 'look-view' }, [frame, layer]);
    const presses = make('div', { className: 'look-commands' });
    const open = make('button', { type: 'button', className: 'btn primary' });
    const note = make('p', { className: 'look-note' });
    note.setAttribute('role', 'status');
    root.classList.add('site-look');
    root.append(make('div', { className: 'look-bar' }, [name, again, compare]), view, presses, open, note);

    let site = { tab_id: 0, address: '', code: '' };
    let with_design = true;
    let width = 1280;
    let turn = 0;
    let adds = { made: false, commands: [] };
    let running = '';   // the code in the layer
    let timer = 0;

    /*
     * fit() — show the website at the width it has in its tab, made smaller. The height of view comes
     * from its style: set here, it would call this again, and Chrome reports that as an error
     */
    function fit() {
        const scale = view.clientWidth / width;
        if (scale > 0) {
            for (const part of [frame, layer]) {
                part.style.width = width + 'px';
                part.style.height = Math.round(view.clientHeight / scale) + 'px'; // the dialog may make it less tall
                part.style.transform = 'scale(' + scale + ')';
            }
        }
    }

    /*
     * design() -> the style sheet to put on the copy
     */
    function design() {
        return look_only(styles_in(site.code).join('\n'));
    }

    /*
     * run() — start the extension in the layer, from the beginning
     */
    function run() {
        clearTimeout(timer);
        if (running === site.code) {
            return;
        }
        running = site.code;
        adds = { made: false, commands: [] };
        layer.src = running === '' ? 'about:blank' : 'look_run.html';
    }

    /*
     * start() — the layer is ready: give it the code, and the Moss modules the code uses
     */
    async function start() {
        const code = running;
        if (code === '' || !layer.src.endsWith('look_run.html')) {
            return;
        }
        const parts = await plan({ id: 'preview', code, options: {} }, { sources: sources_create({}, {}), settings: {} });
        if (code !== running || parts.mode === 'extension') {
            return;
        }
        const modules = {};
        for (const item of parts.modules) {
            modules[item.name] = item.src;
        }
        // It has no address of its own, so there is no narrower target than "*".
        layer.contentWindow.postMessage({ run: { code, modules, aliases: parts.aliases, name: parts.meta.name } }, '*');
    }

    /*
     * show_presses() — what it puts in the toolbar popup, to press here
     */
    function show_presses() {
        presses.replaceChildren();
        for (let i = 0; i < adds.commands.length; i++) {
            const press = make('button', { type: 'button', className: 'btn', textContent: adds.commands[i] });
            press.addEventListener('click', function () {
                with_design = true;
                layer.contentWindow.postMessage({ press: i }, '*');
                draw();
            });
            presses.append(press);
        }
    }

    /*
     * draw() — put the design on the copy, or take it off, without loading it again
     */
    function draw() {
        const css = design();
        const has_design = css.trim() !== '';
        const has_look = has_design || adds.made;
        compare.hidden = !has_look || view.hidden;
        layer.classList.toggle('is-idle', !adds.made || !with_design); // still laid out, so it can say what there is to see
        presses.hidden = view.hidden || adds.made || adds.commands.length === 0;
        before.setAttribute('aria-pressed', String(!with_design));
        after.setAttribute('aria-pressed', String(with_design));
        const inside = frame.contentDocument;
        if (!inside || !inside.head) {
            return;
        }
        let style = inside.getElementById('moss-look');
        if (style === null) {
            style = inside.createElement('style');
            style.id = 'moss-look';
        }
        style.textContent = with_design ? css : '';
        inside.head.append(style); // last, like the real one
        if (!view.hidden) {
            note.textContent = site.code === '' ? 'This is how it looks now. Your change shows here as soon as the AI has answered.' :
                adds.made ? 'This is a still copy of the website, and your extension runs on top of it. Try it here.' :
                    has_design ? 'A still copy of the website with your design on it.' :
                        adds.commands.length > 0 ? 'Press a button to try it on this still copy of the website.' :
                            'This one works with the website itself, so a still copy cannot show it. You see it there right after “Use this”.';
        }
    }

    /*
     * take() — copy the website from its tab and show it
     */
    async function take() {
        turn++;
        const mine = turn;
        open.hidden = true;
        again.disabled = true;
        note.textContent = 'Copying the website…';
        try {
            await loaded(site.tab_id);
            const [result] = await chrome.scripting.executeScript({ target: { tabId: site.tab_id }, func: copy_page, args: [styles_in(site.code)] });
            if (mine !== turn) {
                return;
            }
            width = Math.min(1920, Math.max(360, result.result.width || 1280));
            view.hidden = false;
            frame.srcdoc = still_page(result.result);
            fit();
            run();
        } catch (error) {
            if (mine === turn) {
                view.hidden = true;
                compare.hidden = true;
                note.textContent = 'The website could not be copied. Open it in a tab, then press Update.';
            }
        } finally {
            again.disabled = false;
        }
    }

    frame.addEventListener('load', function () {
        draw();
        const inside = frame.contentDocument;
        if (inside) {
            // It is a picture: nothing in it leads anywhere.
            inside.addEventListener('click', function (event) { event.preventDefault(); }, true);
            inside.addEventListener('submit', function (event) { event.preventDefault(); }, true);
        }
    });
    layer.addEventListener('load', function () {
        start().catch(function (error) { console.warn('Moss: no preview of what it adds', error); });
    });
    window.addEventListener('message', function (event) {
        if (event.source !== layer.contentWindow || !event.data) {
            return;
        }
        const look = event.data.look;
        if (look && Array.isArray(look.commands)) {
            adds = { made: look.made === true, commands: [] };
            for (const caption of look.commands.slice(0, 6)) {
                adds.commands.push(String(caption).slice(0, 60));
            }
            show_presses();
            draw();
        } else if (Number.isFinite(event.data.wheel) && frame.contentWindow) {
            frame.contentWindow.scrollBy(0, event.data.wheel);
        }
    });
    before.addEventListener('click', function () {
        with_design = false;
        draw();
    });
    after.addEventListener('click', function () {
        with_design = true;
        draw();
    });
    again.addEventListener('click', function () { void take(); });
    open.addEventListener('click', async function () {
        open.hidden = true;
        note.textContent = 'Opening the website…';
        site.tab_id = (await chrome.tabs.create({ url: site.address, active: false })).id;
        again.hidden = false;
        await take();
    });
    new ResizeObserver(fit).observe(view);
    return {
        show: async function (next) {
            const same = next.tab_id !== 0 && next.tab_id === site.tab_id && !view.hidden;
            site = { ...next };
            root.hidden = false;
            if (same) {
                run();
                draw();
                return;
            }
            view.hidden = true;
            compare.hidden = true;
            again.hidden = site.tab_id === 0;
            with_design = true;
            name.textContent = site.address ? new URL(site.address).host : '';
            if (site.tab_id !== 0) {
                name.textContent = new URL((await chrome.tabs.get(site.tab_id)).url).host;
                await take();
                return;
            }
            open.hidden = site.address === '';
            open.textContent = 'Show it on ' + name.textContent;
            note.textContent = site.address ? 'Moss opens the website in a new tab and copies its look here.' : 'Open one of its websites in a tab to see the design here.';
        },
        set_code: function (code) {
            site.code = code;
            draw();
            clearTimeout(timer);
            if (!view.hidden) {
                timer = setTimeout(run, SETTLE);
            }
        },
        clear: function () {
            turn++;
            root.hidden = true;
            view.hidden = true;
            frame.srcdoc = '';
            site = { tab_id: 0, address: '', code: '' };
            run();
            layer.classList.add('is-idle');
        },
    };
}
