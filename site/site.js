'use strict';
/*
 * Shows the extensions page address of the visitor's browser, and copies it. A website may not
 * open that page itself.
 */

const BROWSERS = [['Chrome', 'chrome'], ['Edge', 'edge'], ['Brave', 'brave'], ['Opera', 'opera'], ['Vivaldi', 'vivaldi']];
const agent = navigator.userAgent;

/*
 * own_browser() -> the scheme of the browser that shows this page
 */
function own_browser() {
    if (navigator.brave) {
        return 'brave';
    }
    for (const [mark, scheme] of [['Edg/', 'edge'], ['OPR/', 'opera'], ['Vivaldi', 'vivaldi']]) {
        if (agent.includes(mark)) {
            return scheme;
        }
    }
    return 'chrome';
}

/*
 * show(scheme) -> write the address for that browser
 */
function show(scheme) {
    document.querySelector('#address').textContent = scheme + '://extensions';
    document.querySelector('#copy').textContent = 'Copy';
}

const own = own_browser();
for (const [name, scheme] of BROWSERS) {
    const label = document.createElement('label');
    const choice = document.createElement('input');
    choice.type = 'radio';
    choice.name = 'browser';
    choice.checked = scheme === own;
    choice.addEventListener('change', function () { show(scheme); });
    label.append(choice, name);
    document.querySelector('#browsers').append(label);
}
show(own);

const other = document.querySelector('#other');
if (/Android|iPhone|iPad/.test(agent) || (agent.includes('Macintosh') && navigator.maxTouchPoints > 1)) {
    other.textContent = 'Moss works on a computer. Open this page there to install it.';
    other.hidden = false;
    document.querySelector('#send').hidden = false;
} else if (!agent.includes('Chrome/')) {
    other.textContent = 'Moss does not work in this browser yet. Open this page in Chrome, Edge, Brave, Opera or Vivaldi.';
    other.hidden = false;
}

document.querySelector('#copy').addEventListener('click', async function () {
    const address = document.querySelector('#address');
    try {
        await navigator.clipboard.writeText(address.textContent);
        document.querySelector('#copy').textContent = 'Copied';
        address.closest('li').classList.add('done');
    } catch {
        getSelection().selectAllChildren(address); // the visitor can copy it with the keyboard
    }
});

document.querySelector('#download').addEventListener('click', function (event) {
    event.target.closest('li').classList.add('done');
});

document.querySelector('#send').addEventListener('click', async function (event) {
    const url = location.origin + location.pathname;
    const button = event.target;
    try {
        if (navigator.share) {
            await navigator.share({ title: 'Moss: make the web yours', url });
        } else {
            await navigator.clipboard.writeText(url);
            button.textContent = 'Link copied';
        }
    } catch {
        // The visitor closed the share sheet.
    }
});
