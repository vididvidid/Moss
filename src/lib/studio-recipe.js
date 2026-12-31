'use strict';

import { read_recipe } from '../../personal/recipe.js';

/*
 * recipe_page(recipe, reading) -> install an origin-bound reversible page change
 */
function recipe_page(recipe, reading) {
    if (location.origin !== recipe.origin) {
        return;
    }
    let active = false;
    let section = null;
    const style = document.createElement('style');
    style.textContent = reading ? 'article p {font-size: 20px !important; line-height: 1.65 !important;}' :
        '[data-moss-recipe] { display: none !important; }';

    /*
     * update() -> keep only the unique eligible section hidden
     */
    function update() {
        const match = active && !reading ? globalThis.moss_find_section(recipe.kind) : null;
        if (section && section !== match) {
            section.removeAttribute('data-moss-recipe');
        }
        section = match;
        if (match && !match.hasAttribute('data-moss-recipe')) {
            match.setAttribute('data-moss-recipe', '');
        }
    }

    const observer = new MutationObserver(update);
    chrome.storage.local.get({ enabled: true }).then(function (data) {
        set_enabled(data.enabled);
    });
    chrome.storage.onChanged.addListener(function (changes, area) {
        if (area === 'local' && changes.enabled) {
            set_enabled(changes.enabled.newValue);
        }
    });

    /*
     * set_enabled(value) -> remove all page changes when paused
     */
    function set_enabled(value) {
        active = value === true;
        observer.disconnect();
        if (active) {
            document.documentElement.append(style);
            if (!reading) {
                observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true,
                    attributeFilter: ['aria-label', 'role', 'data-essential'] });
            }
        } else {
            style.remove();
        }
        update();
    }
}

/*
 * recipe_popup() -> toggle the installed site change
 */
function recipe_popup() {
    const button = document.querySelector('button');
    chrome.storage.local.get({ enabled: true }).then(function (data) {
        button.textContent = data.enabled ? 'Pause on this site' : 'Resume on this site';
        button.onclick = async function () {
            data.enabled = !data.enabled;
            await chrome.storage.local.set({ enabled: data.enabled });
            button.textContent = data.enabled ? 'Pause on this site' : 'Resume on this site';
        };
    });
}

/*
 * compile_recipe(source, target, reading) -> a standalone package from verified data
 */
export function compile_recipe(source, target, reading = false) {
    const recipe = read_recipe(source);
    const manifest = {
        manifest_version: 3, name: recipe.name, version: '1.0.0', permissions: ['storage'],
        action: { default_popup: 'popup.html' },
        content_scripts: [{ matches: [recipe.origin + '/*'], js: ['target.js', 'page.js'] }],
    };
    return [
        { path: 'manifest.json', content: JSON.stringify(manifest, null, 4) },
        { path: 'target.js', content: target },
        { path: 'page.js', content: "'use strict';\n(" + recipe_page.toString() + ')(' + JSON.stringify(recipe) + ', ' + reading + ');' },
        { path: 'popup.html', content: '<!doctype html><meta charset="utf-8"><button>Loading…</button><script src="popup.js"></script>' },
        { path: 'popup.js', content: "'use strict';\n(" + recipe_popup.toString() + ')();' },
    ];
}
