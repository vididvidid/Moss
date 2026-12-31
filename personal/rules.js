'use strict';

(function () {
    if (globalThis.moss_target) {
        return;
    }
    const selectors = {
        stories: 'main > section[aria-label="Trending stories"]',
        lessons: 'main > section[aria-label="Recommended lessons"]',
    };

    /*
     * target(key) -> a unique, supported section or null
     */
    function target(key) {
        if (!Object.hasOwn(selectors, key)) {
            return null;
        }
        const matches = document.querySelectorAll(selectors[key]);
        if (matches.length !== 1) {
            return null;
        }
        const section = matches[0];
        if (section.matches('[data-essential],[role]') ||
            section.querySelector('[data-essential],form,dialog,input,button,video,article,nav,iframe,[role]')) {
            return null;
        }
        return section;
    }

    globalThis.moss_target = target;
    if (location.protocol !== 'https:' || !chrome.storage) {
        return;
    }
    const key = 'rules:' + location.origin;
    const style = document.createElement('style');
    style.textContent = '[data-moss-saved]{display:none!important}';
    document.documentElement.append(style);
    const applied = new Set();
    let saved = [];

    /*
     * apply(rules) -> reconcile the current document with saved rules
     */
    function apply(rules) {
        saved = Array.isArray(rules) ? rules : [];
        const next = new Set();
        for (const rule of saved) {
            const section = rule.enabled && target(rule.kind);
            if (section) {
                next.add(section);
                if (!section.hasAttribute('data-moss-saved')) {
                    section.setAttribute('data-moss-saved', '');
                }
            }
        }
        for (const section of applied) {
            if (!next.has(section)) {
                section.removeAttribute('data-moss-saved');
            }
        }
        applied.clear();
        for (const section of next) {
            applied.add(section);
        }
    }

    const observer = new MutationObserver(function () {
        apply(saved);
    });
    observer.observe(document.documentElement, {
        subtree: true, childList: true, attributes: true,
        attributeFilter: ['aria-label', 'role', 'data-essential'],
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
