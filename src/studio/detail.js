'use strict';
/*
 * Studio shows the few things most people change, or everything. The choice is remembered.
 * What is folded away is decided in detail.css by the data-detail mark on the page.
 */
const KEY = 'moss.studio.detail';

/*
 * saved_detail() -> 'simple' or 'all'
 */
function saved_detail() {
    try {
        return localStorage.getItem(KEY) === 'all' ? 'all' : 'simple';
    } catch (error) {
        return 'simple';
    }
}

/*
 * install_detail(place, on_change) -> set(detail): adds the two-way switch to place and marks
 * the page. set() changes what is shown now without remembering it.
 */
export function install_detail(place, on_change) {
    const group = document.createElement('div');
    group.className = 'segments detail-switch';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', 'How much to show');
    const buttons = {};

    /*
     * set(detail) — show the simple or the full editor
     */
    function set(detail) {
        document.documentElement.dataset.detail = detail;
        for (const name of Object.keys(buttons)) {
            buttons[name].setAttribute('aria-pressed', String(name === detail));
        }
        on_change(detail);
    }
    for (const [name, label] of [['simple', 'Simple'], ['all', 'All options']]) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.detail = name;
        button.textContent = label;
        button.addEventListener('click', function () {
            localStorage.setItem(KEY, name);
            set(name);
        });
        buttons[name] = button;
        group.append(button);
    }
    place.append(group);
    set(saved_detail());
    return set;
}
