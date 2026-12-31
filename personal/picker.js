'use strict';

(function () {
    const id = 'moss-personal-picker';
    if (document.getElementById(id)) {
        return;
    }
    const candidates = [];
    for (const section of document.querySelectorAll('main > section, main > aside')) {
        if (section.matches('[data-essential], [role], [hidden]') ||
            section.querySelector('[data-essential],form,dialog,input,button,video,article,nav,iframe,[role]') ||
            !section.getClientRects().length) {
            continue;
        }
        candidates.push(section);
    }
    const previous = document.activeElement;
    const panel = document.createElement('div');
    panel.id = id;
    panel.style.cssText = 'position:fixed;bottom:16px;right:16px;z-index:2147483647;background:white;color:#17171a;padding:16px;border-radius:16px;box-shadow:0 8px 32px #0003;font:16px system-ui';
    const root = panel.attachShadow({ mode: 'open' });
    const message = document.createElement('div');
    message.textContent = candidates.length ? 'Choose a section' : 'No suitable sections here';
    root.append(message);
    const outlines = new Map();

    /*
     * close() -> restore the page and the previous focus
     */
    function close() {
        document.removeEventListener('keydown', keyboard, true);
        document.removeEventListener('click', choose, true);
        for (const section of outlines.keys()) {
            section.removeAttribute("data-moss-selectable");
        }
        panel.remove();
        previous.focus({ preventScroll: true });
    }

    /*
     * keyboard(event) -> cancel without activating page shortcuts
     */
    function keyboard(event) {
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopImmediatePropagation();
            close();
        }
    }

    /*
     * choose(event) -> intercept the selected section before its links activate
     */
    function choose(event) {
        for (const section of candidates) {
            if (section.contains(event.target)) {
                event.preventDefault();
                event.stopImmediatePropagation();
                close();
                return;
            }
        }
    }

    for (const section of candidates) {
        outlines.set(section, section.getAttribute('style'));
        section.setAttribute("data-moss-selectable", "");
        const button = document.createElement('button');
        button.textContent = section.getAttribute('aria-label') || 'Section ' + outlines.size;
        button.onclick = close;
        root.append(button);
    }
    const cancel = document.createElement('button');
    cancel.textContent = 'Cancel';
    cancel.onclick = close;
    root.append(cancel);
    const style = document.createElement("style");
    style.textContent = "[data-moss-selectable]{outline:3px solid #0064d9!important}";
    panel.append(style);
    document.body.append(panel);
    document.addEventListener('keydown', keyboard, true);
    document.addEventListener('click', choose, true);
    root.querySelector('button').focus();
})();
