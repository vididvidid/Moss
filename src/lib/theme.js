'use strict';

import { glyph } from './glyphs.js';
import { spread } from './motion.js';

export const THEME_CACHE_KEY = 'moss_theme';

/*
 * system_dark() -> true when OS prefers dark color scheme
 */
export function system_dark() {
    return typeof globalThis.matchMedia === 'function' &&
        globalThis.matchMedia('(prefers-color-scheme: dark)').matches;
}

/*
 * normalize_theme(value) -> 'auto' | 'light' | 'dark'
 */
export function normalize_theme(value) {
    if (value === 'light' || value === 'dark') {
        return value;
    }
    return 'auto';
}

/*
 * effective_theme(pref) -> 'light' | 'dark'
 */
export function effective_theme(pref) {
    const normalized = normalize_theme(pref);
    if (normalized === 'light' || normalized === 'dark') {
        return normalized;
    }
    return system_dark() ? 'dark' : 'light';
}

/*
 * apply_theme(pref) -> 'light' | 'dark' after applying to documentElement and cache
 */
export function apply_theme(pref) {
    const normalized = normalize_theme(pref);
    if (typeof document !== 'undefined' && document.documentElement) {
        document.documentElement.dataset.theme = normalized;
    }
    try {
        if (typeof localStorage !== 'undefined') {
            localStorage.setItem(THEME_CACHE_KEY, normalized);
        }
    } catch (error) {
        // Ignore storage quota or sandboxed localStorage errors.
    }
    return effective_theme(normalized);
}

/*
 * next_theme(current_pref) -> 'light' | 'dark' toggled from current effective mode
 */
export function next_theme(current_pref) {
    return effective_theme(current_pref) === 'dark' ? 'light' : 'dark';
}

/*
 * render_theme_button(button, pref) — update icon, label, and state on a theme button
 */
export function render_theme_button(button, pref) {
    if (!button) {
        return;
    }
    const resolved = effective_theme(pref);
    const label = resolved === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
    button.replaceChildren(glyph(resolved === 'dark' ? 'sun' : 'moon'));
    button.setAttribute('aria-label', label);
    button.title = label;
    button.dataset.mode = resolved;
}

/*
 * init_theme(button, on_change) -> Promise<string> resolved theme preference
 */
export async function init_theme(button, on_change) {
    let current_pref = 'auto';
    try {
        if (typeof localStorage !== 'undefined') {
            current_pref = normalize_theme(localStorage.getItem(THEME_CACHE_KEY));
        }
    } catch (error) {
        current_pref = 'auto';
    }
    apply_theme(current_pref);
    render_theme_button(button, current_pref);

    const has_chrome = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
    if (has_chrome) {
        try {
            const got = await chrome.storage.local.get('settings');
            const raw = got && got.settings ? got.settings : {};
            current_pref = normalize_theme(raw['editor.theme']);
            apply_theme(current_pref);
            render_theme_button(button, current_pref);
            if (on_change) {
                on_change(current_pref);
            }
        } catch (error) {
            // Keep cached theme if storage is unavailable.
        }
    }

    if (button) {
        button.addEventListener('click', async function () {
            const chosen = next_theme(current_pref);
            current_pref = chosen;
            await spread(button, function () {
                apply_theme(chosen);
                render_theme_button(button, chosen);
                if (on_change) {
                    on_change(chosen);
                }
            });
            if (has_chrome) {
                try {
                    const got = await chrome.storage.local.get('settings');
                    const raw = got && got.settings ? got.settings : {};
                    const next_settings = Object.assign({}, raw, { 'editor.theme': chosen });
                    await chrome.storage.local.set({ settings: next_settings });
                } catch (error) {
                    // Local cache already reflects the chosen theme.
                }
            }
        });
    }

    if (has_chrome && chrome.storage.onChanged) {
        chrome.storage.onChanged.addListener(function (changes, area) {
            if (area !== 'local' || !changes.settings || !changes.settings.newValue) {
                return;
            }
            const next_pref = normalize_theme(changes.settings.newValue['editor.theme']);
            if (next_pref === current_pref) {
                return;
            }
            current_pref = next_pref;
            apply_theme(current_pref);
            render_theme_button(button, current_pref);
            if (on_change) {
                on_change(current_pref);
            }
        });
    }

    if (typeof globalThis.matchMedia === 'function') {
        const media = globalThis.matchMedia('(prefers-color-scheme: dark)');
        if (media && typeof media.addEventListener === 'function') {
            media.addEventListener('change', function () {
                if (current_pref === 'auto') {
                    apply_theme('auto');
                    render_theme_button(button, 'auto');
                }
            });
        }
    }

    return current_pref;
}
