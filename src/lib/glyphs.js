'use strict';

/* One 24-unit drawing grid at every size. Paths are local, including script fallbacks. */
const PATHS = {
    previous: 'M15 5l-7 7 7 7',
    next: 'M9 5l7 7-7 7',
    search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
    plus: 'M12 4v16M4 12h16',
    pause: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M10 9v6M14 9v6',
    play: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M10 8.5l5.5 3.5-5.5 3.5Z',
    undo: 'M9 5L3 10l6 5M4 10h11q6 0 6 5t-6 5h-3',
    redo: 'M15 5l6 5-6 5M20 10H9q-6 0-6 5t6 5h3',
    focus: 'M3 9V5q0-2 2-2h4M15 3h4q2 0 2 2v4M21 15v4q0 2-2 2h-4M9 21H5q-2 0-2-2v-4M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
    hide: 'M3 3l18 18M10 5q7-1 12 7l-3 4M15 18Q8 21 2 12l4-5M9 10a3 3 0 0 0 5 4',
    read: 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
    save: 'M5 5q0-2 2-2h10q2 0 2 2v16l-7-5-7 5Z',
    note: 'M6 3h12q2 0 2 2v14q0 2-2 2H6q-2 0-2-2V5q0-2 2-2M8 8h8M8 12h8M8 16h4',
    code: 'M7 7l-5 5 5 5M17 7l5 5-5 5M14 4l-4 16',
    print: 'M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6ZM17 11h1',
    rotate: 'M4 10A8 8 0 1 1 5 17M4 4v6h6',
    record: 'M9 8l12 5-5 2 3 5-2 1-3-5-3 4ZM4 3l2 2M2 10h3M11 2v3M17 5l-2 2M4 16l2-2',
    highlight: 'M4 16L16 4l4 4L8 20H4ZM11 9l4 4M13 20h8',
    translate: 'M2 6h12M8 3v3M12 6Q11 13 3 17M5 10l5 5M12 21l5-12 5 12M14 17h6',
    text: 'M3 6h12M9 6v13M6 19h6M18 10v8M14 14h8',
    clean: 'M10 3Q10 11 3 12q7 1 7 9 1-8 8-9-7-1-8-9M18 3v5M15.5 5.5h5',
    count: 'M8 3L5 21M18 3l-3 18M3 9h18M2 15h18',
    folder: 'M3 7q0-2 2-2h5l2 2h7q2 0 2 2v9q0 2-2 2H5q-2 0-2-2ZM3 10h18',
    mail: 'M3 5h18v14H3ZM3 6l9 7 9-7',
    panel: 'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2M14 4v16',
    link: 'M9 15l6-6M10 7l3-3a5 5 0 0 1 7 7l-3 3M14 17l-3 3a5 5 0 0 1-7-7l3-3',
    clock: 'M12 3a9 9 0 1 0 9 9 9 9 0 0 0-9-9M12 7v5l4 2',
    audio: 'M3 10v4M7.5 6v12M12 3v18M16.5 8v8M21 10v4',
    photo: 'M3 4h18v16H3ZM3 16l6-6 5 5 3-3 4 4M15 8h1',
    import: 'M12 3v12M7 10l5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
    more: 'M5 12h.1M12 12h.1M19 12h.1',
};

/*
 * glyph(name) -> decorative SVG for a labelled control
 */
export function glyph(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('glyph');
    const path = document.createElementNS(svg.namespaceURI, 'path');
    path.setAttribute('d', PATHS[name] || PATHS.code);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', name === 'more' ? '3.5' : '1.8');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    svg.append(path);
    return svg;
}
