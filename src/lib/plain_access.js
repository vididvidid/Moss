'use strict';
/*
 * What code may do, in words a person without technical background can judge.
 */
import { site_label } from './site_rules.js';

const PLAIN = {
    storage: 'Remembers its own settings and notes', unlimitedStorage: '', offscreen: '', alarms: 'Does things at set times', scripting: '',
    notifications: 'Shows notifications', contextMenus: 'Adds items to the right-click menu', downloads: 'Saves files to your computer',
    cookies: 'Reads and changes cookies', history: 'Reads and clears your browsing history', browsingData: 'Clears browsing data',
    bookmarks: 'Reads and changes your bookmarks', tabs: 'Sees and manages your open tabs', topSites: 'Sees the websites you visit most',
    sessions: 'Sees recently closed tabs', clipboardWrite: 'Copies to your clipboard', clipboardRead: 'Reads your clipboard',
};

/*
 * plain_access(planned) -> string[] for a bundler plan, without repeats
 */
export function plain_access(planned) {
    const out = [];
    const hosts = [];
    for (const item of planned.permissions) {
        const text = Object.hasOwn(PLAIN, item.name) ? PLAIN[item.name] : 'Uses Chrome’s “' + item.name + '”';
        if (text && !out.includes(text)) {
            out.push(text);
        }
    }
    for (const item of planned.host_permissions) {
        const name = item.name === '<all_urls>' ? 'All websites' : site_label(item.name);
        if (!hosts.includes(name)) {
            hosts.push(name);
        }
    }
    if (hosts.includes('All websites')) {
        out.push('Can contact any website');
    } else if (hosts.length) {
        out.push('Can contact ' + hosts.join(', '));
    }
    return out;
}
