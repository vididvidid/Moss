'use strict';

(function () {
    const sections = document.querySelectorAll('main > section, main > aside');
    const candidates = [];
    for (const section of sections) {
        if (section.matches('[data-essential]') || section.querySelector('[data-essential],form,dialog,input,button,video,article')) {
            continue;
        }
        candidates.push(section);
    }
    if (candidates.length) {
        candidates[0].scrollIntoView({ block: 'nearest' });
    }
})();
