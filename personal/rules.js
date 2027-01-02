'use strict';

(function () {
    if (globalThis.moss_target) {
        return;
    }
    const target = globalThis.moss_find_section;
    globalThis.moss_target = target;
    if (location.protocol !== 'https:' || !chrome.storage) {
        return;
    }
    const key = 'rules:' + location.origin;
    const style = document.createElement('style');
    style.textContent = '[data-moss-saved]{display:none!important}' +
        '[data-moss-text="18"]>p{font-size:18px!important}[data-moss-text="22"]>p{font-size:22px!important}[data-moss-text="26"]>p{font-size:26px!important}';
    document.documentElement.append(style);
    const applied = new Map();   // part of the page -> the attribute it got
    let saved = [];

    /*
     * apply(rules) -> reconcile the current document with saved rules. A rule whose part is not
     * surely there does nothing, and its change goes away.
     */
    function apply(rules) {
        saved = Array.isArray(rules) ? rules : [];
        const next = new Map();
        for (const rule of saved) {
            const part = rule.enabled ? target(rule.kind) : null;
            if (part === null) {
                continue;
            }
            const name = rule.kind === 'article' ? 'data-moss-text' : 'data-moss-saved';
            const value = rule.kind === 'article' ? String(rule.size) : '';
            next.set(part, name);
            if (part.getAttribute(name) !== value) {
                part.setAttribute(name, value);
            }
        }
        for (const [part, name] of applied) {
            if (next.get(part) !== name) {
                part.removeAttribute(name);
            }
        }
        applied.clear();
        for (const [part, name] of next) {
            applied.set(part, name);
        }
    }

    const observer = new MutationObserver(function () {
        apply(saved);
    });
    observer.observe(document.documentElement, {
        subtree: true, childList: true, attributes: true,
        attributeFilter: ['aria-label', 'role', 'data-essential', 'contenteditable', 'aria-live', 'onclick'],
    });
    chrome.storage.local.get(key).then(function (data) {
        apply(data[key]);
    });
    chrome.storage.onChanged.addListener(function (changes, area) {
        if (area === 'local' && changes[key]) {
            apply(changes[key].newValue);
        }
    });
})();
