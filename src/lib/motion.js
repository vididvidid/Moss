'use strict';
/*
 * The little that src/motion.css cannot do alone: where a dialog grows from, and the theme
 * that spreads out from its button.
 */

/*
 * calm() -> true when the person asked their computer for less motion
 */
export function calm() {
    return typeof globalThis.matchMedia !== 'function' || globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/*
 * grow_from(x, y) — dialogs opened next grow from this distance to the middle of the window
 */
function grow_from(x, y) {
    document.documentElement.style.setProperty('--press-x', x + 'px');
    document.documentElement.style.setProperty('--press-y', y + 'px');
}

/*
 * install_motion() — dialogs open from where the person pressed; from the middle for keys
 */
export function install_motion() {
    document.addEventListener('pointerdown', function (event) {
        grow_from(Math.round(event.clientX - innerWidth / 2), Math.round(event.clientY - innerHeight / 2));
    }, { capture: true, passive: true });
    document.addEventListener('keydown', function () { grow_from(0, 0); }, { capture: true, passive: true });
}

/*
 * spread(button, change) — make a change of the whole page visible as a circle growing from a button
 */
export async function spread(button, change) {
    if (typeof document.startViewTransition !== 'function' || calm() || document.hidden) {
        change();
        return;
    }
    const box = button.getBoundingClientRect();
    const root = document.documentElement;
    root.style.setProperty('--spread-x', box.left + box.width / 2 + 'px');
    root.style.setProperty('--spread-y', box.top + box.height / 2 + 'px');
    root.dataset.spread = '';
    const transition = document.startViewTransition(change);
    transition.ready.catch(function () {}); // skipped when another one starts; the change still happens
    transition.finished.catch(function () {}).then(function () { delete root.dataset.spread; });
    await transition.updateCallbackDone;
}
