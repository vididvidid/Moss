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
    gear: 'M4 7h9M17 7h3M15 5v4M4 17h3M11 17h9M9 15v4',
    shield: 'M12 3l8 3v6q0 6-8 9-8-3-8-9V6Z',
    trash: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6',
    info: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v6M12 7.5v.1',
    globe: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M3 12h18M12 3q5 9 0 18M12 3q-5 9 0 18',
    share: 'M12 15V3M7 8l5-5 5 5M5 12v7q0 2 2 2h10q2 0 2-2v-7',
    blocks: 'M4 4h7v7H4ZM13 13h7v7h-7ZM13 4h7v5h-7ZM4 15h7v5H4Z',
    more: 'M5 12h.1M12 12h.1M19 12h.1',
    sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
    moon: 'M20.4 14.8A8.5 8.5 0 0 1 9.2 3.6a8.5 8.5 0 1 0 11.2 11.2Z',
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

const WORDMARK_STROKES = [
    'M28 400 V280 A60 60 0 0 1 148 280 V424 M148 280 A60 60 0 0 1 268 280 V410',
    'M146 252 C128 228 96 226 76 228 C44 232 30 254 34 274 C38 296 62 304 90 310 C120 316 148 324 150 350 C152 374 128 374 96 374 C70 374 44 366 30 346',
];

const WORDMARK_BUMPS = [
    [28, 244, 24], [62, 208, 26], [108, 198, 24], [148, 224, 17],
    [188, 198, 26], [234, 208, 24], [268, 244, 24], [364, 258, 22],
    [402, 216, 25], [456, 202, 27], [510, 216, 25], [548, 258, 22],
    [676, 214, 21], [714, 206, 23], [752, 226, 18], [894, 214, 21],
    [932, 206, 23], [970, 226, 18],
];

const WORDMARK_DRIPS = [
    [440, 396, 32, 56, 16],
    [696, 380, 28, 60, 14],
    [914, 380, 28, 44, 14],
];

/*
 * moss_wordmark() -> decorative SVG of the custom Moss Type wordmark
 */
export function moss_wordmark() {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '-12 90 1040 380');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('moss-wordmark');

    const strokes = document.createElementNS(ns, 'g');
    strokes.setAttribute('stroke', 'currentColor');
    strokes.setAttribute('stroke-width', '56');
    strokes.setAttribute('stroke-linecap', 'round');
    strokes.setAttribute('stroke-linejoin', 'round');
    strokes.setAttribute('fill', 'none');

    const m_path = document.createElementNS(ns, 'path');
    m_path.setAttribute('d', WORDMARK_STROKES[0]);
    const o_circle = document.createElementNS(ns, 'circle');
    o_circle.setAttribute('cx', '456');
    o_circle.setAttribute('cy', '312');
    o_circle.setAttribute('r', '88');
    const s1 = document.createElementNS(ns, 'path');
    s1.setAttribute('d', WORDMARK_STROKES[1]);
    s1.setAttribute('transform', 'translate(612 0)');
    const s2 = document.createElementNS(ns, 'path');
    s2.setAttribute('d', WORDMARK_STROKES[1]);
    s2.setAttribute('transform', 'translate(830 0)');
    const stalk = document.createElementNS(ns, 'path');
    stalk.setAttribute('d', 'M716 196 C718 170 722 150 728 132');
    stalk.setAttribute('stroke-width', '9');
    strokes.append(m_path, o_circle, s1, s2, stalk);

    const fills = document.createElementNS(ns, 'g');
    fills.setAttribute('fill', 'currentColor');
    for (let i = 0; i < WORDMARK_BUMPS.length; i++) {
        const b = WORDMARK_BUMPS[i];
        const c = document.createElementNS(ns, 'circle');
        c.setAttribute('cx', String(b[0]));
        c.setAttribute('cy', String(b[1]));
        c.setAttribute('r', String(b[2]));
        fills.append(c);
    }
    for (let i = 0; i < WORDMARK_DRIPS.length; i++) {
        const d = WORDMARK_DRIPS[i];
        const r = document.createElementNS(ns, 'rect');
        r.setAttribute('x', String(d[0]));
        r.setAttribute('y', String(d[1]));
        r.setAttribute('width', String(d[2]));
        r.setAttribute('height', String(d[3]));
        r.setAttribute('rx', String(d[4]));
        fills.append(r);
    }

    const spore = document.createElementNS(ns, 'ellipse');
    spore.setAttribute('cx', '730');
    spore.setAttribute('cy', '120');
    spore.setAttribute('rx', '11');
    spore.setAttribute('ry', '15');
    spore.setAttribute('transform', 'rotate(14 730 120)');
    spore.setAttribute('fill', 'var(--spore, #F2B544)');

    svg.append(strokes, fills, spore);
    return svg;
}

/*
 * mount_wordmark(root) -> replace [data-wordmark] placeholders with the Moss Type SVG
 */
export function mount_wordmark(root) {
    const scope = root || document;
    for (const el of scope.querySelectorAll('[data-wordmark]')) {
        const sr = document.createElement('span');
        sr.className = 'sr-only';
        sr.textContent = el.textContent || 'Moss';
        el.replaceChildren(moss_wordmark(), sr);
    }
}
