'use strict';
/*
 * Page access for exported extensions. Both functions are copied into the export's
 * worker, so they may not use anything outside themselves.
 */

/*
 * read_page(part, tab_id) -> title, address, selection or text of that tab, or of the one the user is on
 */
export async function read_page(part, tab_id) {
    if (!['title', 'address', 'selection', 'text'].includes(part)) {
        throw new Error('Read the page title, address, selection or text.');
    }
    const [tab] = tab_id ? [{ id: tab_id }] : await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    let result;
    try {
        [result] = await chrome.scripting.executeScript({
            target: { tabId: tab.id }, args: [part],
            func: function (wanted) {
                const values = {
                    title: document.title,
                    address: location.href,
                    selection: String(window.getSelection()),
                    text: wanted === 'text' && document.body ? document.body.innerText : '',
                };
                return values[wanted].slice(0, 100000);
            },
        });
    } catch (error) {
        throw new Error('This page is not available. Open a website, then start from the toolbar icon, menu or shortcut.');
    }
    return result.result;
}

/*
 * hide_on_page(selector, tab_id) -> how many elements were hidden in that tab, or in the one the user is on
 */
export async function hide_on_page(selector, tab_id) {
    if (typeof selector !== 'string' || !selector.trim() || selector.length > 2000) {
        throw new Error('Enter a CSS selector.');
    }
    const [tab] = tab_id ? [{ id: tab_id }] : await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    let result;
    try {
        [result] = await chrome.scripting.executeScript({
            target: { tabId: tab.id }, args: [selector],
            func: function (wanted) {
                let found;
                try {
                    found = document.querySelectorAll(wanted);
                } catch (error) {
                    return -1;
                }
                for (const element of found) {
                    element.style.setProperty('display', 'none', 'important');
                }
                return found.length;
            },
        });
    } catch (error) {
        throw new Error('This page is not available. Open a website, then start from the toolbar icon, menu or shortcut.');
    }
    if (result.result < 0) {
        throw new Error('That CSS selector is not valid.');
    }
    return result.result;
}
