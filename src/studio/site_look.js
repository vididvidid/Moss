'use strict';
/*
 * The preview of an extension that changes a website: a still copy of that website, with the
 * extension's design on it. Before and After compare the two. What an extension does, such as new
 * buttons, shows when it really runs, under "See it live".
 */
import { page_parts } from '../lib/live_check.js';
import { copy_page, look_only, still_page } from '../lib/site_snapshot.js';

const SHAPE = 10 / 16;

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
    const view = make('div', { className: 'look-view' }, [frame]);
    const open = make('button', { type: 'button', className: 'btn primary' });
    const note = make('p', { className: 'look-note' });
    note.setAttribute('role', 'status');
    root.classList.add('site-look');
    root.append(make('div', { className: 'look-bar' }, [name, again, compare]), view, open, note);

    let site = { tab_id: 0, address: '', code: '' };
    let with_design = true;
    let width = 1280;
    let turn = 0;

    /*
     * fit() — show the website at the width it has in its tab, made smaller
     */
    function fit() {
        const scale = view.clientWidth / width;
        if (scale > 0) {
            view.style.height = Math.round(view.clientWidth * SHAPE) + 'px';
            frame.style.width = width + 'px';
            frame.style.height = Math.round(view.clientWidth * SHAPE / scale) + 'px';
            frame.style.transform = 'scale(' + scale + ')';
        }
    }

    /*
     * design() -> the style sheet to put on the copy
     */
    function design() {
        return look_only(page_parts(site.code).styles.join('\n'));
    }

    /*
     * draw() — put the design on the copy, or take it off, without loading it again
     */
    function draw() {
        const css = design();
        const has_design = css.trim() !== '';
        compare.hidden = !has_design || view.hidden;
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
                has_design ? 'A still copy of the website with your design on it.' :
                    'This one changes what the website does, not its look. See it live to try it.';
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
            const [result] = await chrome.scripting.executeScript({ target: { tabId: site.tab_id }, func: copy_page, args: [page_parts(site.code).styles] });
            if (mine !== turn) {
                return;
            }
            width = Math.min(1920, Math.max(360, result.result.width || 1280));
            view.hidden = false;
            frame.srcdoc = still_page(result.result);
            fit();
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
        },
        clear: function () {
            turn++;
            root.hidden = true;
            view.hidden = true;
            frame.srcdoc = '';
            site = { tab_id: 0, address: '', code: '' };
        },
    };
}
