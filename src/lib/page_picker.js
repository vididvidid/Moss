'use strict';
/*
 * Choosing a part of a website by pointing at it. pick_part runs inside the website, so it may not
 * use anything outside itself. It gives back how to find the part, never the words in it.
 */

/*
 * pick_part() -> Promise of { one, all, count, name } for the pressed part. After Escape, one is ''.
 *   one: a selector for just this part;  all: one for everything like it, count of them
 *   name: what it is, such as "Heading"
 *   how: what "one" goes by: 'id', 'class', 'tag', or 'place' when only its position tells it apart.
 *     Finding one match today says nothing about tomorrow, so a place is never enough to remember.
 */
export function pick_part() {
    const NAMES = { A: 'Link', BUTTON: 'Button', IMG: 'Picture', VIDEO: 'Video', INPUT: 'Field', TABLE: 'Table', UL: 'List', LI: 'List item', P: 'Text', NAV: 'Menu', FORM: 'Form', ASIDE: 'Side bar', HEADER: 'Top bar', FOOTER: 'Bottom bar', IFRAME: 'Embedded page' };
    const MADE_UP = /\d{3}|[0-9a-f]{6}|^[a-z]{1,2}$|[_-]{2}[A-Za-z0-9]{5}/; // names that change with every new version of a website

    /*
     * matches(selector) -> how many parts it finds
     */
    function matches(selector) {
        try {
            return document.querySelectorAll(selector).length;
        } catch (error) {
            return 0;
        }
    }

    /*
     * alike(node) -> a selector for the node by what it is called, such as "p.price"
     */
    function alike(node) {
        let out = node.localName;
        for (const name of node.classList) {
            if (!MADE_UP.test(name) && out.split('.').length < 4) {
                out += '.' + CSS.escape(name);
            }
        }
        return out;
    }

    /*
     * exact(node) -> a selector for only this node, as short as it can be
     */
    function exact(node) {
        let path = '';
        for (let part = node; part !== null && part !== document.documentElement; part = part.parentElement) {
            if (part.id && !MADE_UP.test(part.id) && matches('#' + CSS.escape(part.id)) === 1) {
                return '#' + CSS.escape(part.id) + path;
            }
            let own = alike(part);
            if (matches(own + path) === 1) {
                return own + path;
            }
            let place = 1;
            for (let other = part.previousElementSibling; other !== null; other = other.previousElementSibling) {
                place += other.localName === part.localName ? 1 : 0;
            }
            own = part.localName + ':nth-of-type(' + place + ')';
            if (matches(own + path) === 1) {
                return own + path;
            }
            path = ' > ' + own + path;
        }
        return 'html' + path;
    }

    return new Promise(function (resolve) {
        const host = document.createElement('div');
        host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none';
        const root = host.attachShadow({ mode: 'closed' });
        const box = document.createElement('div');
        box.style.cssText = 'position:fixed;border:3px solid #f0a020;border-radius:6px;background:#f0a02022';
        const note = document.createElement('div');
        note.textContent = 'Press the part you mean. Esc to stop.';
        note.style.cssText = 'position:fixed;left:50%;bottom:24px;translate:-50%;padding:12px 24px;border-radius:999px;background:#10241a;color:#fff;font:600 16px system-ui';
        root.append(box, note);
        document.documentElement.append(host);

        /*
         * part_of(event) -> the element under the pointer
         */
        function part_of(event) {
            return document.elementFromPoint(event.clientX, event.clientY);
        }

        /*
         * point(event) — put the frame around what would be chosen
         */
        function point(event) {
            const node = part_of(event);
            if (node !== null) {
                const place = node.getBoundingClientRect();
                box.style.left = place.left - 3 + 'px';
                box.style.top = place.top - 3 + 'px';
                box.style.width = place.width + 'px';
                box.style.height = place.height + 'px';
            }
        }

        /*
         * finish(result) — leave the page as it was
         */
        function finish(result) {
            for (const type of ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup']) {
                window.removeEventListener(type, press, true);
            }
            window.removeEventListener('pointermove', point, true);
            window.removeEventListener('keydown', key, true);
            host.remove();
            resolve(result);
        }

        /*
         * press(event) — the website must not see this press; the click that ends it chooses
         */
        function press(event) {
            event.preventDefault();
            event.stopImmediatePropagation();
            const node = part_of(event);
            if (event.type === 'click' && node !== null) {
                const all = alike(node);
                const title = /^H[1-6]$/.test(node.tagName) ? 'Heading' : NAMES[node.tagName] || 'Box';
                const one = exact(node);
                const how = one.includes(':nth-of-type(') ? 'place' : one.startsWith('#') ? 'id' : one.includes('.') ? 'class' : 'tag';
                finish({ one, all, count: matches(all), name: title, how });
            }
        }

        /*
         * key(event) — Escape stops it
         */
        function key(event) {
            if (event.key === 'Escape') {
                event.preventDefault();
                finish({ one: '' });
            }
        }

        for (const type of ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup']) {
            window.addEventListener(type, press, true);
        }
        window.addEventListener('pointermove', point, true);
        window.addEventListener('keydown', key, true);
    });
}
