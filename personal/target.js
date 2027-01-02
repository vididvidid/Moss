'use strict';

(function () {
    // A section that holds any of these is more than a list to read. It is never hidden.
    const busy = '[data-essential],form,dialog,input,select,textarea,button,video,audio,article,nav,iframe,[role],[contenteditable],[aria-live],[onclick]';

    /*
     * article_here() -> the article of this page when it has the one layout Moss supports, or null:
     * the same rule as in src/lib/sure_part.js
     */
    function article_here() {
        const found = document.querySelectorAll('main > article');
        if (found.length !== 1 || found[0].querySelector('h1') === null) {
            return null;
        }
        const busy = 'form, input, textarea, select, button, dialog, [contenteditable], [role=alert], [role=alertdialog], [role=dialog], [role=status]';
        return found[0].querySelector(busy) === null && found[0].querySelectorAll(':scope > p').length >= 3 ? found[0] : null;
    }

    /*
     * target(key) -> a unique, supported part of the page or null. Null pauses a rule on this page.
     */
    function target(key) {
        const selectors = {
            stories: 'main > section[aria-label="Trending stories"]',
            lessons: 'main > section[aria-label="Recommended lessons"]',
        };
        if (key === 'article') {
            return article_here();
        }
        if (!Object.hasOwn(selectors, key)) {
            return null;
        }
        const matches = document.querySelectorAll(selectors[key]);
        if (matches.length !== 1) {
            return null;
        }
        const section = matches[0];
        if (section.matches('[data-essential],[role],[contenteditable],[aria-live],[onclick]') || section.querySelector(busy)) {
            return null;
        }
        return section;
    }

    globalThis.moss_find_section = target;
})();
