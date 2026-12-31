'use strict';
/*
 * Runs before a page is painted, so a light Moss never flashes dark on a dark computer or the
 * other way round. theme.js keeps this copy of the choice up to date.
 */
try {
    const kept = localStorage.getItem('moss_theme');
    if (kept === 'light' || kept === 'dark') {
        document.documentElement.dataset.theme = kept;
    }
} catch (error) {
    // Without storage the computer's own choice is used.
}
