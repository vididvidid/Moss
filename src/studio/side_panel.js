'use strict';
/*
 * Moss in Chrome's side panel, next to a website: the New screen first (index.html?new&tab),
 * then the live preview of what was made (script.html?id&tab, see beside.js). panel_bar.js goes
 * from there to the rest of Moss.
 */
import { site_pattern } from '../lib/site_rules.js';

/*
 * show_beside(tab, page) — open a Studio page in the side panel of that tab. Call it from a
 * press: Chrome opens the panel only then. Throws when there is no side panel.
 */
export async function show_beside(tab, page) {
    await chrome.sidePanel.setOptions({ tabId: tab.id, path: 'src/studio/' + page + '&tab=' + tab.id, enabled: true });
    await chrome.sidePanel.open({ tabId: tab.id });
}

/*
 * can_sit_beside(address) -> true for a website that an extension can be made for
 */
function can_sit_beside(address) {
    try {
        site_pattern(new URL(address).origin);
        return /^https?:/.test(address);
    } catch (error) {
        return false;
    }
}

/*
 * new_page(address) -> { site, address }: the New screen for the website at that address. site is
 * '' for a page that is not a website.
 */
export function new_page(address) {
    const site = can_sit_beside(address) ? new URL(address).origin : '';
    return { site, address: 'index.html?new=' + encodeURIComponent(site) };
}

/*
 * start_new(tab) — make an extension for the website in this tab, with the website in view. On a
 * page that is not a website, or without a side panel, the New screen opens in its own tab.
 */
export async function start_new(tab) {
    const page = new_page(tab && tab.url ? tab.url : '');
    if (page.site !== '' && chrome.sidePanel && chrome.sidePanel.open) {
        try {
            await show_beside(tab, page.address);
            return;
        } catch (error) {
            console.warn('Moss: no side panel here', error);
        }
    }
    await chrome.tabs.create({ url: chrome.runtime.getURL('src/studio/' + page.address) });
}
