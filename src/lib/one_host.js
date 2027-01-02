'use strict';
/*
 * One website, exactly as typed: "www.example.com" is not "example.com". Used where an extension
 * gets access to a single secure website. Anything that could mean something else is refused, so
 * that nobody gives more access than they read. Also copied into the website (tools/site.mjs).
 */

/*
 * one_host(text) -> { host, problem }: the host name, or '' and what to type instead
 */
export function one_host(text) {
    const value = text.trim().toLowerCase();
    const rest = value.replace(/^https:\/\//, '');
    let problem = '';
    if (rest === '') {
        problem = 'Type a website, such as www.example.com.';
    } else if (/^[a-z][a-z0-9+.-]*:\/\//.test(rest)) {
        problem = 'This works only on secure websites. Use an https address.';
    } else if (/[\s@\\*]/.test(rest)) {
        problem = 'Type only the name of the website, such as www.example.com.';
    } else if (/[?#]/.test(rest) || /\/./.test(rest)) {
        problem = 'Type the website without what comes after its name.';
    } else if (rest.includes(':')) {
        problem = 'Type the website without a port number.';
    }
    if (problem !== '') {
        return { host: '', problem };
    }
    const name = rest.replace(/\/$/, '');
    const host = URL.canParse('https://' + name) ? new URL('https://' + name).hostname : '';
    const valid = host.length <= 253 && /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{1,58}[a-z0-9])$/.test(host);
    return valid ? { host, problem: '' } : { host: '', problem: 'That is not a website. Try www.example.com.' };
}

/*
 * host_match(host) -> the match pattern for only this secure website: all its pages, on any port
 */
export function host_match(host) {
    return 'https://' + host + '/*';
}
