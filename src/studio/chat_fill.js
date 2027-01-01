'use strict';
/*
 * Puts a request into the message box of a chat website the user is signed in to. It never
 * presses send and never reads the conversation: the user does both.
 */

const TRY_MS = 250;
const TRIES = 80;       // 20 seconds for the website to load

/*
 * put_text(text, origin) -> 'filled', 'busy' when something is already written there, or
 * 'missing'. Runs inside the website, so it may not use anything outside itself.
 */
function put_text(text, origin) {
    if (location.origin !== origin) {
        return 'missing'; // for example a sign-in page elsewhere
    }
    let box = null;
    let largest = 0;
    for (const found of document.querySelectorAll('[contenteditable="true"], textarea')) {
        const size = found.getBoundingClientRect();
        const area = size.width * size.height;
        if (size.width > 150 && area > largest && !found.disabled && !found.readOnly && getComputedStyle(found).visibility === 'visible') {
            box = found;
            largest = area;
        }
    }
    if (box === null) {
        return 'missing';
    }
    const plain = box instanceof HTMLTextAreaElement;
    if ((plain ? box.value : box.textContent).trim() !== '') {
        return 'busy';
    }
    box.focus();
    if (!plain) {
        // These editors keep their own copy of the text, so hand it over the way a paste does.
        const carried = new DataTransfer();
        carried.setData('text/plain', text);
        if (!box.dispatchEvent(new ClipboardEvent('paste', { clipboardData: carried, bubbles: true, cancelable: true }))) {
            return 'filled';
        }
    }
    return document.execCommand('insertText', false, text) ? 'filled' : 'missing';
}

/*
 * fill_chat(url, text) -> 'filled', 'busy' or 'missing' for a new tab with that chat
 */
export async function fill_chat(url, text) {
    const tab = await chrome.tabs.create({ url });
    let ready = false;
    for (let i = 0; i < TRIES; i++) {
        await new Promise(function (resolve) { setTimeout(resolve, TRY_MS); });
        const now = await chrome.tabs.get(tab.id).catch(function () { return null; });
        if (now === null) {
            return 'missing'; // closed by the user
        }
        if (now.status !== 'complete') {
            continue;
        }
        if (!ready) {
            ready = true; // one more round, so the website can wake its message box up
            continue;
        }
        const [answer] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: put_text, args: [text, new URL(url).origin] })
            .catch(function () { return [{ result: 'missing' }]; });
        if (answer.result !== 'missing') {
            return answer.result;
        }
    }
    return 'missing';
}
