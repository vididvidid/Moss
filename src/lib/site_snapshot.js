'use strict';
/*
 * A still copy of an open website, for showing an extension's design on it inside Studio. The
 * copy is made and kept on this computer. It has no scripts, and nothing typed into the page.
 */

/*
 * copy_page(own_styles) -> { html, base, width }. Runs inside the website, so it may not use
 * anything outside itself. own_styles: style sheets to leave out, those of the extension itself.
 */
export function copy_page(own_styles) {
    const LEFT_OUT = ['SCRIPT', 'NOSCRIPT', 'OBJECT', 'EMBED', 'BASE'];
    const MOST_PARTS = 30000;
    // Parts of a website must not come alive in the copy, so they belong to an empty document.
    const quiet = document.implementation.createHTMLDocument('');
    let count = 0;

    /*
     * rules_of(sheet) -> its rules as text, also those a script put in; null when they are secret
     */
    function rules_of(sheet) {
        try {
            const out = [];
            for (const rule of sheet.cssRules) {
                out.push(rule.cssText);
            }
            return out.join('\n');
        } catch (error) {
            return null;
        }
    }

    /*
     * add_sheets(sheets, parent) — style sheets that exist only in memory
     */
    function add_sheets(sheets, parent) {
        for (const sheet of sheets || []) {
            const style = quiet.createElement('style');
            style.textContent = rules_of(sheet) || '';
            parent.append(style);
        }
    }

    /*
     * clean(part, copy) — take out what runs, loads other pages or was typed
     */
    function clean(part, copy) {
        for (const { name } of [...copy.attributes]) {
            if (/^on/i.test(name) || ['srcset', 'loading', 'crossorigin', 'integrity', 'nonce', 'ping'].includes(name)) {
                copy.removeAttribute(name);
            }
        }
        const tag = part.tagName.toUpperCase();
        if (tag === 'IMG' && (part.currentSrc || part.src)) {
            copy.setAttribute('src', part.currentSrc || part.src);
        } else if (tag === 'IFRAME' || tag === 'VIDEO' || tag === 'AUDIO' || tag === 'SOURCE') {
            copy.removeAttribute('src');
            copy.removeAttribute('srcdoc');
        } else if (tag === 'INPUT' && !['button', 'submit', 'reset'].includes(part.type)) {
            copy.removeAttribute('value');
        }
    }

    /*
     * copy_of(part) -> a copy with everything in it, or null for what is left out
     */
    function copy_of(part) {
        count++;
        if (count > MOST_PARTS || part.nodeType === Node.COMMENT_NODE) {
            return null;
        }
        if (part.nodeType !== Node.ELEMENT_NODE) {
            return quiet.importNode(part, false);
        }
        const tag = part.tagName.toUpperCase();
        if (LEFT_OUT.includes(tag) || (tag === 'META' && part.httpEquiv) || (tag === 'LINK' && !/stylesheet/i.test(part.rel))) {
            return null;
        }
        const copy = quiet.importNode(part, false);
        clean(part, copy);
        if (tag === 'STYLE') {
            if (own_styles.includes(part.textContent) || (part.sheet !== null && part.sheet.disabled)) {
                return null;
            }
            copy.textContent = (part.sheet !== null && rules_of(part.sheet)) || part.textContent;
            return copy;
        }
        if (tag === 'TEXTAREA' || part.isContentEditable) {
            return copy;
        }
        if (part.shadowRoot) {
            const inside = quiet.createElement('template');
            inside.setAttribute('shadowrootmode', 'open');
            add_sheets(part.shadowRoot.adoptedStyleSheets, inside.content);
            add_children(part.shadowRoot, inside.content);
            copy.append(inside);
        }
        add_children(part, copy);
        return copy;
    }

    /*
     * add_children(from, to) — copy everything inside
     */
    function add_children(from, to) {
        for (const child of from.childNodes) {
            const copy = copy_of(child);
            if (copy !== null) {
                to.append(copy);
            }
        }
    }

    const page = copy_of(document.documentElement);
    const head = page.querySelector('head');
    if (head !== null) {
        add_sheets(document.adoptedStyleSheets, head);
    }
    return { html: page.outerHTML, base: document.baseURI, width: innerWidth };
}

/*
 * still_page(copy) -> the document to show: links and pictures work from the website's address,
 * and nothing in it can run, send or open anything
 */
export function still_page(copy) {
    const base = copy.base.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
    const first = '<meta http-equiv="Content-Security-Policy" content="script-src \'none\'; connect-src \'none\'; frame-src \'none\'; object-src \'none\'; form-action \'none\'">' +
        '<meta name="referrer" content="no-referrer"><base href="' + base + '">';
    const html = /<head[^>]*>/i.test(copy.html) ? copy.html : copy.html.replace(/<html[^>]*>/i, function (found) { return found + '<head></head>'; });
    return '<!doctype html>' + html.replace(/<head[^>]*>/i, function (found) { return found + first; });
}

/*
 * look_only(css) -> the style sheet without anything that loads from elsewhere. A design is shown
 * before the person has agreed to it, so it may not contact anyone.
 */
export function look_only(css) {
    return css.replace(/@import[^;]*;?/gi, '').replace(/(?:url|image-set|image|src)\(\s*(?:"[^"]*"|'[^']*'|[^)]*)\s*\)/gi, 'none');
}
