'use strict';
/*
 * What is on screen while an AI works: Moss stacking blocks, the steps that really happened,
 * and the time. There is no percentage, because no AI says how far it is.
 */
import { look_at, moss_face } from '../lib/moss_face.js';
import { calm } from '../lib/motion.js';

const DROP_EVERY = 1250;   // milliseconds between two blocks
const TOWER = 4;           // blocks in view; older ones sink out of the scene
const COLOURS = 5;         // block colours in ai.css
const CHEER = 650;         // milliseconds to see that it is finished

/*
 * node(tag, class_name, text) -> a new element
 */
function node(tag, class_name, text) {
    const made = document.createElement(tag);
    made.className = class_name;
    if (text) {
        made.textContent = text;
    }
    return made;
}

/*
 * make_progress(place) -> { start(text), step(text), finish(), stop() } drawn inside place
 *   start(text)   show the scene with its first step
 *   step(text)    the step before is done, this one has begun
 *   finish()      Promise; everything is done, resolves when that was visible
 *   stop()        hide the scene
 */
export function make_progress(place) {
    const face = moss_face('all');
    const tower = node('div', 'build-tower');
    const scene = node('div', 'build-scene');
    const title = node('strong', 'build-title');
    const clock = node('span', 'build-clock');
    const steps = node('ol', 'build-steps');
    const head = node('div', 'build-head');
    let timers = [];
    let began = 0;
    let dropped = 0;
    let page_title = '';

    scene.setAttribute('aria-hidden', 'true');
    clock.setAttribute('aria-hidden', 'true'); // a screen reader would read every second
    scene.append(face, tower);
    head.append(title, clock);
    place.append(scene, head, steps, node('p', 'build-note', 'Most take under a minute. You can use another tab meanwhile.'));

    /*
     * drop() — one more block lands and the tower sinks to make room
     */
    function drop() {
        const block = node('i', 'build-block');
        block.dataset.colour = String(dropped++ % COLOURS);
        tower.append(block);
        const blocks = [...tower.children];
        for (const [index, item] of blocks.entries()) {
            const at = index - Math.max(blocks.length - TOWER, 0);
            item.style.setProperty('--at', String(at));
            if (at < -1) {
                item.remove();
            }
        }
        const box = tower.getBoundingClientRect();
        look_at(face, box.left + box.width / 2, box.top);
    }

    /*
     * tick() — the time so far
     */
    function tick() {
        const seconds = Math.floor((Date.now() - began) / 1000);
        clock.textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    }

    /*
     * step(text) — mark the step before as done and show this one
     */
    function step(text) {
        if (steps.lastElementChild) {
            steps.lastElementChild.className = 'is-done';
        }
        steps.append(node('li', 'is-now', text));
    }

    /*
     * stop() — hide the scene and give the tab its name back
     */
    function stop() {
        for (const timer of timers) {
            clearInterval(timer);
        }
        timers = [];
        place.hidden = true;
        if (page_title && document.title.startsWith('Building')) {
            document.title = page_title;
        }
    }

    /*
     * start(text) — show the scene from the beginning
     */
    function start(text) {
        stop();
        began = Date.now();
        page_title = document.title;
        document.title = 'Building… ' + page_title;
        steps.replaceChildren();
        tower.replaceChildren();
        place.classList.remove('is-finished');
        place.hidden = false;
        title.textContent = 'Building your extension';
        step(text);
        tick();
        timers.push(setInterval(tick, 1000));
        drop();
        if (!calm()) {
            timers.push(setInterval(drop, DROP_EVERY));
        }
        place.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
    }

    /*
     * finish() -> once Moss has cheered; a tab in the background says it is ready
     */
    async function finish() {
        steps.lastElementChild.className = 'is-done';
        title.textContent = 'Ready to check';
        place.classList.add('is-finished');
        if (document.hidden) {
            const name = page_title;
            document.title = 'Ready to check: ' + name;
            document.addEventListener('visibilitychange', function () { document.title = name; }, { once: true });
            return;
        }
        if (!calm()) {
            await new Promise(function (resolve) { setTimeout(resolve, CHEER); });
        }
    }

    return { start, step, finish, stop };
}
