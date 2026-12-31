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
    let selected = null;

    /*
     * hide(section) -> show a reversible change for this document
     */
    function hide(section) {
        document.removeEventListener('click', choose, true);
        for (const candidate of candidates) {
            candidate.removeAttribute('data-moss-selectable');
        }
        selected = section;
        selected.setAttribute('data-moss-hidden', '');
        const undo = document.createElement('button');
        undo.textContent = 'Undo';
        undo.onclick = close;
        message.textContent = 'Section hidden until reload';
        root.replaceChildren(message, undo);
        undo.focus();
        if (location.protocol === 'https:' && !location.port) {
            for (const kind of ['stories', 'lessons']) {
                if (globalThis.moss_target(kind) === section) {
                    const save = document.createElement('button');
                    save.textContent = 'Remember on this site';
                    save.onclick = async function () {
                        save.disabled = true;
                        try {
                            const reply = await chrome.runtime.sendMessage({ type: 'pending', kind });
                            if (reply.ok) {
                                message.textContent = 'Open Moss Personal to confirm site access.';
                                save.remove();
                                return;
                            }
                            message.textContent = reply.message;
                        } catch (error) {
                            message.textContent = 'Could not save. Try again.';
                        }
                        save.disabled = false;
                    };
                    root.append(save);
                }
            }
        }
    }

    /*
     * close() -> restore the page and the previous focus
     */
    function close() {
        document.removeEventListener('keydown', keyboard, true);
        document.removeEventListener('click', choose, true);
        if (selected && typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id) {
            chrome.runtime.sendMessage({ type: 'cancel' }).catch(function () {});
        }
        if (selected) {
            selected.removeAttribute('data-moss-hidden');
        }
        for (const section of candidates) {
            section.removeAttribute('data-moss-selectable');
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
                hide(section);
                return;
            }
        }
    }

    for (const section of candidates) {

        section.setAttribute('data-moss-selectable', '');
        const button = document.createElement('button');
        button.textContent = section.getAttribute('aria-label') || 'Section ' + (candidates.indexOf(section) + 1);
        button.onclick = function () {
            hide(section);
        };
        root.append(button);
    }
    const cancel = document.createElement('button');
    cancel.textContent = 'Cancel';
    cancel.onclick = close;
    root.append(cancel);
    const style = document.createElement('style');
    style.textContent = '[data-moss-selectable]{outline:3px solid #0064d9!important}[data-moss-hidden]{display:none!important}';
    panel.append(style);
    document.body.append(panel);
    document.addEventListener('keydown', keyboard, true);
    document.addEventListener('click', choose, true);
    root.querySelector('button').focus();
})();
