'use strict';
/*
 * Moss, alive: the creature from the logo as a drawing whose eyes can look around.
 * It blinks and sways through src/motion.css, which also keeps it still for people who
 * asked their computer for less motion.
 */

const BODY = '<path d="M90 388V238C90 172 138 124 198 124C228 124 248 136 256 152C264 136 284 124 314 124C374 124 422 172 422 238V362A33 33 0 0 1 356 362V258C356 234 340 220 318 220C296 220 290 236 290 258V414A34 34 0 0 1 222 414V258C222 236 216 220 194 220C172 220 156 234 156 258V388A33 33 0 0 1 90 388Z"/>' +
    '<circle cx="98" cy="214" r="24"/><circle cx="114" cy="174" r="27"/><circle cx="146" cy="142" r="29"/><circle cx="190" cy="124" r="31"/><circle cx="232" cy="132" r="22"/>' +
    '<circle cx="256" cy="148" r="14"/><circle cx="280" cy="132" r="22"/><circle cx="322" cy="124" r="31"/><circle cx="366" cy="142" r="29"/><circle cx="398" cy="174" r="27"/>' +
    '<circle cx="414" cy="214" r="24"/><circle cx="106" cy="392" r="22"/><circle cx="256" cy="420" r="23"/><circle cx="390" cy="366" r="22"/>';

const DRAWING = '<svg xmlns="http://www.w3.org/2000/svg" class="moss-face" aria-hidden="true" viewBox="VIEW">' +
    '<g class="moss-stalk"><path d="M150 130C146 96 140 80 132 64" fill="none" stroke="#3DB46D" stroke-width="9" stroke-linecap="round"/><ellipse cx="129" cy="52" rx="11" ry="15" transform="rotate(-18 129 52)" fill="#F2B544"/></g>' +
    '<g class="moss-stalk late"><path d="M356 130C362 88 368 66 376 44" fill="none" stroke="#3DB46D" stroke-width="9" stroke-linecap="round"/><ellipse cx="379" cy="32" rx="11" ry="15" transform="rotate(16 379 32)" fill="#F2B544"/></g>' +
    `<g fill="#1E7A4C" transform="translate(0 14)">${BODY}</g><g fill="#3DB46D">${BODY}</g>` +
    '<g class="moss-eyes"><g fill="#fff"><ellipse cx="200" cy="170" rx="29" ry="34"/><ellipse cx="312" cy="170" rx="29" ry="34"/></g>' +
    '<g class="moss-pupils"><g fill="#13201A"><circle cx="200" cy="170" r="19"/><circle cx="312" cy="170" r="19"/></g><g fill="#fff"><circle cx="194" cy="162" r="6.5"/><circle cx="306" cy="162" r="6.5"/></g></g></g>' +
    '<path d="M243 204Q256 216 269 204" fill="none" stroke="#13201A" stroke-width="7" stroke-linecap="round"/></svg>';

const REACH = 10;   // how far a pupil moves inside its eye, in drawing units

/*
 * moss_face(part) -> the drawing: 'all' of Moss, or only the 'top' that peeks over something
 */
export function moss_face(part) {
    const text = DRAWING.replace('VIEW', part === 'top' ? '66 14 380 246' : '66 14 380 436');
    return document.importNode(new DOMParser().parseFromString(text, 'image/svg+xml').documentElement, true);
}

/*
 * look_at(face, x, y) — turn the eyes towards a point of the window
 */
export function look_at(face, x, y) {
    const box = face.getBoundingClientRect();
    const across = x - (box.left + box.width / 2);
    const down = y - (box.top + box.height / 2);
    const far = Math.max(Math.hypot(across, down), 1);
    const reach = Math.min(far / 12, REACH);
    face.querySelector('.moss-pupils').style.transform = `translate(${across / far * reach}px, ${down / far * reach}px)`;
}

/*
 * follow_pointer(face) — the eyes follow the mouse, at most once a frame
 */
export function follow_pointer(face) {
    let waiting = false;
    document.addEventListener('pointermove', function (event) {
        if (waiting || !face.checkVisibility()) {
            return;
        }
        waiting = true;
        requestAnimationFrame(function () {
            waiting = false;
            look_at(face, event.clientX, event.clientY);
        });
    }, { passive: true });
}
