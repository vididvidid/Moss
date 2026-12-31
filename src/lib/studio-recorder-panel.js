'use strict';

/*
 * mount_recorder_panel() -> control the page recorder from a Chrome side panel
 */
export function mount_recorder_panel() {
    const root = document.querySelector('main');
    const heading = document.createElement('h1');
    heading.textContent = 'Click recorder';
    const status = document.createElement('output');
    status.setAttribute('role', 'status');
    status.textContent = 'Pick a matched website, then choose Record or Play.';
    root.append(heading);
    let session_tab;
    for (const [command, label] of [['record', 'Record'], ['play', 'Play'], ['stop', 'Stop']]) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.addEventListener('click', async function () {
            button.disabled = true;
            try {
                const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
                const tab = command === 'stop' && session_tab !== undefined ? session_tab : active && active.id;
                if (!Number.isInteger(tab)) {
                    throw new Error('Choose a website tab first.');
                }
                const response = await chrome.tabs.sendMessage(tab, { kind: 'studio-recorder-panel', command }, { frameId: 0 });
                status.textContent = response.message;
                if (response.ok) {
                    session_tab = command === 'stop' ? undefined : tab;
                }
            } catch (error) {
                status.textContent = 'The recorder is unavailable on that tab. Open a page matching the project’s site scope.';
            } finally {
                button.disabled = false;
            }
        });
        root.append(button);
    }
    root.append(status);
}
