'use strict';

(function () {
    /*
     * target(key) -> a unique, supported section or null
     */
    function target(key) {
        const selectors = {
            stories: 'main > section[aria-label="Trending stories"]',
            lessons: 'main > section[aria-label="Recommended lessons"]',
        };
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

    globalThis.moss_find_section = target;
})();
