'use strict';
/*
 * Drag and drop for lists of blocks and components. Dragging is an extra: every list
 * also has buttons that do the same with a keyboard or a touch screen.
 */

// The browser hides drag data until the drop, so the piece being dragged is kept here.
let dragged = null;

/*
 * make_draggable(node, kind, value) -> let node be dragged as { kind, value }
 */
export function make_draggable(node, kind, value) {
    node.draggable = true;
    node.addEventListener('dragstart', function (event) {
        // Editing text inside a card must select text, not move the card.
        if (event.target !== node) {
            return;
        }
        event.stopPropagation();
        dragged = { kind, value };
        event.dataTransfer.effectAllowed = 'copyMove';
        event.dataTransfer.setData('text/plain', '');
        node.classList.add('dragging');
    });
    node.addEventListener('dragend', function () {
        dragged = null;
        node.classList.remove('dragging');
    });
}

/*
 * drop_index(items, event) -> the position the pointer is over, 0 to items.length
 */
export function drop_index(items, event) {
    for (let i = 0; i < items.length; i++) {
        const box = items[i].getBoundingClientRect();
        if (box.height > 0 && event.clientY < box.top + box.height / 2) {
            return i;
        }
    }
    return items.length;
}

/*
 * make_drop_list(list, kinds, on_drop) -> accept pieces and call on_drop(piece, index).
 * The list's children, minus the marker, must match the data one to one.
 */
export function make_drop_list(list, kinds, on_drop) {
    const marker = document.createElement(list.tagName === 'OL' || list.tagName === 'UL' ? 'li' : 'div');
    marker.className = 'drop-marker';
    marker.setAttribute('aria-hidden', 'true');

    /*
     * items() -> the list's own children
     */
    function items() {
        const out = [];
        for (const child of list.children) {
            if (child !== marker) {
                out.push(child);
            }
        }
        return out;
    }

    list.addEventListener('dragover', function (event) {
        if (!dragged || !kinds.includes(dragged.kind)) {
            return;
        }
        event.preventDefault();
        const children = items();
        const next = children[drop_index(children, event)] || null;
        if (marker.parentNode !== list || marker.nextSibling !== next) {
            list.insertBefore(marker, next);
        }
    });
    list.addEventListener('dragleave', function (event) {
        if (!list.contains(event.relatedTarget)) {
            marker.remove();
        }
    });
    list.addEventListener('drop', function (event) {
        if (!dragged || !kinds.includes(dragged.kind)) {
            return;
        }
        event.preventDefault();
        const piece = dragged;
        dragged = null;
        marker.remove();
        on_drop(piece, drop_index(items(), event));
    });
    document.addEventListener('dragend', function () { marker.remove(); });
}

/*
 * moved(list, from, to) -> a copy with one item moved to a drop position
 */
export function moved(list, from, to) {
    const next = list.slice();
    const [item] = next.splice(from, 1);
    next.splice(to > from ? to - 1 : to, 0, item);
    return next;
}
