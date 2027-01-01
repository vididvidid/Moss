'use strict';
/*
 * Moss's side panel: follows the active tab of its window and shows the panel a script
 * in that tab mirrors there (GM_sidePanel, src/shared/runtime/panel.js). The script's
 * HTML is untrusted, so it is drawn in a sandboxed frame (frame.html) that has no
 * extension powers; this page only passes messages between that frame and Moss.
 *
 * struct side {
 *     port: chrome port | null;   to Moss's service worker
 *     window_id: number;
 *     tab_id: number | null;      the tab being followed
 *     frame_ready: boolean;
 *     pending: string | null;     HTML that came before the frame was ready
 *     empty_timer: number;        pending switch to the empty note
 * }
 */

const side = { port: null, window_id: -1, tab_id: null, frame_ready: false, pending: null, empty_timer: 0 };

// A page that reloads or navigates drops its panel and offers it again a moment later;
// the old copy stays up that long instead of flashing the empty note.
const EMPTY_DELAY_MS = 1500;

/*
 * $(id) -> the element with that id
 */
function $(id) {
    return document.getElementById(id);
}

/*
 * to_frame(html) — draw the script's HTML in the sandboxed frame
 */
function to_frame(html) {
    if (!side.frame_ready) {
        side.pending = html;
        return;
    }
    $('frame').contentWindow.postMessage({ moss_html: html }, '*');
}

/*
 * show_list(panels, showing) — the picker (only with more than one) or the empty note
 */
function show_list(panels, showing) {
    const pick = $('pick');
    pick.replaceChildren();
    for (const p of panels) {
        const option = document.createElement('option');
        option.value = p.key;
        option.textContent = p.title;
        option.selected = p.key === showing;
        pick.append(option);
    }
    $('bar').hidden = panels.length < 2;
    clearTimeout(side.empty_timer);
    side.empty_timer = 0;
    if (showing !== null) {
        $('empty').hidden = true;
        $('frame').hidden = false;
    } else if (!$('frame').hidden) {
        side.empty_timer = setTimeout(show_empty, EMPTY_DELAY_MS);
    }
}

/*
 * show_empty() — no panel on this tab: the note instead of the frame
 */
function show_empty() {
    clearTimeout(side.empty_timer);
    side.empty_timer = 0;
    $('empty').hidden = false;
    $('frame').hidden = true;
    to_frame('');
}

/*
 * follow(tab_id) — show the panel of that tab
 */
function follow(tab_id) {
    if (tab_id !== side.tab_id && !$('frame').hidden) {
        show_empty(); // another tab: its panel (if any) comes next, not the old one
    }
    side.tab_id = tab_id;
    if (side.port !== null) {
        side.port.postMessage({ watch: tab_id });
    }
}

/*
 * follow_active() -> Promise; follow the active tab of this window
 */
async function follow_active() {
    const tabs = await chrome.tabs.query({ active: true, windowId: side.window_id });
    follow(tabs.length > 0 ? tabs[0].id : null);
}

/*
 * connect() — talk to Moss; reconnects when the service worker restarts
 */
function connect() {
    side.port = chrome.runtime.connect({ name: 'moss-sidepanel' });
    side.port.onMessage.addListener(function (msg) {
        if (msg.panels !== undefined) {
            show_list(msg.panels, msg.showing);
        }
        if (msg.render !== undefined) {
            to_frame(msg.render.html);
        }
    });
    side.port.onDisconnect.addListener(function () {
        void chrome.runtime.lastError;
        side.port = null;
        setTimeout(function () {
            connect();
            follow(side.tab_id);
        }, 300);
    });
}

window.addEventListener('message', function (event) {
    if (event.source !== $('frame').contentWindow || !event.data) {
        return;
    }
    if (event.data.moss_ready) {
        side.frame_ready = true;
        if (side.pending !== null) {
            to_frame(side.pending);
            side.pending = null;
        }
    } else if (side.port === null) {
        return; // reconnecting: the click is dropped
    } else if (event.data.moss_event) {
        side.port.postMessage({ event: event.data.moss_event });
    } else if (typeof event.data.moss_open === 'string') {
        side.port.postMessage({ open_url: event.data.moss_open });
    }
});

$('pick').addEventListener('change', function () {
    if (side.port !== null) {
        side.port.postMessage({ show: $('pick').value });
    }
});

/*
 * offer_moss() — in Moss itself, the empty panel opens all of Moss. An exported extension ships
 * this file too, in another folder, and has nothing to open.
 */
function offer_moss() {
    if (!location.pathname.startsWith('/src/')) {
        return;
    }
    const button = document.createElement('button');
    button.id = 'open-moss';
    button.textContent = 'Open Moss here';
    button.addEventListener('click', async function () {
        const tab_id = side.tab_id;
        void chrome.sidePanel.setOptions({ tabId: tab_id, path: 'src/dashboard/index.html?tab=' + tab_id, enabled: true });
        await chrome.sidePanel.open({ tabId: tab_id });
    });
    $('empty').append(button);
}

chrome.tabs.onActivated.addListener(function (info) {
    if (info.windowId === side.window_id) {
        follow(info.tabId);
    }
});

/*
 * main() — find this window, connect, follow its active tab
 */
async function main() {
    const win = await chrome.windows.getCurrent();
    side.window_id = win.id;
    offer_moss();
    connect();
    await follow_active();
}

main();
