'use strict';
/*
 * The living background of Moss's own pages: soft light, a low bed of moss with swaying
 * stalks along the bottom, and a few spores drifting up. It lies behind everything, cannot
 * be pressed, and only moves finished pictures, so it costs next to nothing. The looks are
 * in src/ambient.css. Exported extensions never get it.
 */
const STALKS = [6, 13, 27, 38, 61, 74, 88];           // per cent from the left
const SPORES = [4, 12, 21, 33, 46, 57, 69, 78, 87, 95];
const SETTING = 'appearance.ambient';

const BED = '<svg xmlns="http://www.w3.org/2000/svg" class="air-bed" viewBox="0 0 1200 120" preserveAspectRatio="none">' +
    '<path class="far" d="M0 120V74C60 44 120 40 180 62C230 30 320 26 380 58C450 34 520 40 570 66C640 30 730 28 790 60C850 38 930 36 980 64C1050 38 1130 42 1200 70V120Z"/>' +
    '<path class="near" d="M0 120V96C50 72 110 70 160 90C220 62 300 64 350 90C420 70 480 72 540 94C600 66 690 66 740 90C810 70 870 72 920 94C990 68 1080 68 1130 90C1160 82 1180 82 1200 86V120Z"/></svg>';
const STALK = '<svg xmlns="http://www.w3.org/2000/svg" class="air-stalk" viewBox="0 0 40 120">' +
    '<path d="M20 120C18 84 24 58 21 26" fill="none" stroke-width="3" stroke-linecap="round"/><ellipse cx="21" cy="17" rx="6" ry="10"/></svg>';

/*
 * drawing(text) -> an element from the svg text above
 */
function drawing(text) {
    return document.importNode(new DOMParser().parseFromString(text, 'image/svg+xml').documentElement, true);
}

/*
 * build_air() -> the whole background, one element
 */
function build_air() {
    const air = document.createElement('div');
    air.className = 'moss-air';
    air.setAttribute('aria-hidden', 'true');
    for (const name of ['air-light', 'air-light late']) {
        const light = document.createElement('i');
        light.className = name;
        air.append(light);
    }
    for (let i = 0; i < STALKS.length; i++) {
        const stalk = drawing(STALK);
        // Different heights and times, so they never sway as one.
        stalk.style.cssText = `left: ${STALKS[i]}%; height: ${72 + (i * 29) % 48}px; animation-duration: ${5 + (i * 7) % 4}s; animation-delay: -${(i * 13) % 9}s`;
        air.append(stalk);
    }
    air.append(drawing(BED));
    for (let i = 0; i < SPORES.length; i++) {
        const spore = document.createElement('i');
        spore.className = 'air-spore' + (i % 3 === 0 ? ' leaf' : '');
        spore.style.cssText = `left: ${SPORES[i]}%; animation-duration: ${22 + (i * 7) % 16}s; animation-delay: -${(i * 11) % 30}s; --drift: ${i % 2 ? -36 : 36}px`;
        air.append(spore);
    }
    return air;
}

/*
 * install_ambient() — draw the background and follow its switch in Settings
 */
export async function install_ambient() {
    const got = await chrome.storage.local.get('settings');

    /*
     * draw(settings) — add or remove it
     */
    function draw(settings) {
        const old = document.querySelector('.moss-air');
        const on = (settings || {})[SETTING] !== false;
        if (on && old === null) {
            document.body.prepend(build_air());
        } else if (!on && old !== null) {
            old.remove();
        }
    }
    chrome.storage.onChanged.addListener(function (changes, area) {
        if (area === 'local' && changes.settings) {
            draw(changes.settings.newValue);
        }
    });
    draw(got.settings);
}
