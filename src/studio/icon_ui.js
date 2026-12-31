'use strict';
/*
 * The extension's icon in Studio: Moss draws one for everything, and draws another on request.
 */
import { app_icon, icon_url } from '../lib/app_icon.js';
import { change_look, load_looks, seed_for } from '../lib/extensions_list.js';

/*
 * install_icon(place) -> show(key, own): draws the icon of the extension with that key; own is
 * a picture from its header, which is used until a new icon is asked for
 */
export function install_icon(place) {
    const image = document.createElement('img');
    const button = document.createElement('button');
    let shown = '';
    let picture = '';
    image.alt = 'Icon';
    image.referrerPolicy = 'no-referrer';
    button.type = 'button';
    button.className = 'btn';
    button.id = 'new-icon';
    button.textContent = 'New icon';
    place.classList.add('icon-field');
    place.append(image, button);

    /*
     * draw() — show what is kept for this extension
     */
    async function draw() {
        const key = shown;
        const looks = await load_looks();
        if (key === shown) {
            const chosen = looks[key] && looks[key].seed;
            image.src = picture && !chosen ? picture : icon_url(app_icon(seed_for(key, looks)));
        }
    }
    button.addEventListener('click', async function () {
        await change_look(shown, { seed: crypto.randomUUID() });
        await draw();
    });
    return function (key, own) {
        shown = key;
        picture = /^(https:|data:image\/)/.test(own || '') ? own : '';
        void draw();
    };
}
