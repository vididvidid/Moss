'use strict';
/*
 * What the walk-throughs share: starting a browser with Moss, clicking where a viewer can see
 * it, captions, and recording the screen.
 *
 * MOSS_PLAYWRIGHT  path to a playwright package     MOSS_CHROMIUM  browser executable
 * MOSS_VIDEO       optional folder for recordings. Needs ffmpeg and a 1280x900 display
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.MOSS_PLAYWRIGHT || 'playwright');
export const ROOT = fileURLToPath(new URL('../', import.meta.url));
export const VIDEO = process.env.MOSS_VIDEO || '';
const SIZE = { width: 1280, height: 800 };

/*
 * film(file) -> stop(): record this display to an mp4 file until stop() is called
 */
export function film(file) {
    const recorder = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'x11grab', '-draw_mouse', '0', '-video_size', '1280x900', '-framerate', '15',
        '-i', process.env.DISPLAY, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-pix_fmt', 'yuv420p', file], { stdio: ['pipe', 'inherit', 'inherit'] });
    const ended = new Promise(function (resolve) { recorder.on('close', resolve); });
    return async function () {
        recorder.stdin.end('q'); // ffmpeg finishes the file properly on q
        await ended;
    };
}

/*
 * pause(page, time) -> give a viewer time to read; no waiting when nothing is recorded
 */
export async function pause(page, time) {
    if (VIDEO) {
        await page.waitForTimeout(time);
    }
}

/*
 * caption(page, text) -> show what happens next along the bottom of a recording
 */
export async function caption(page, text) {
    if (!VIDEO) {
        return;
    }
    await page.evaluate(function (words) {
        let bar = document.getElementById('demo-caption');
        if (!bar) {
            bar = document.createElement('div');
            bar.id = 'demo-caption';
            bar.popover = 'manual'; // stays above open dialogs
            bar.style.cssText = 'position:fixed;inset:auto auto 24px 32px;margin:0;width:fit-content;border:0;padding:12px 24px;border-radius:14px;' +
                'background:#10241a;color:#fff;font:600 20px system-ui;box-shadow:0 8px 32px #0005;pointer-events:none';
            document.body.append(bar);
        }
        bar.textContent = words;
        bar.hidePopover();
        bar.showPopover();
    }, text);
    await pause(page, 1100);
}

/*
 * press(page, target) -> click where a viewer can see it
 */
export async function press(page, target) {
    if (VIDEO) {
        await target.scrollIntoViewIfNeeded();
        await target.evaluate(function (node) {
            node.style.outline = '4px solid #f0a020';
            node.style.outlineOffset = '2px';
        });
        await pause(page, 500);
        await target.evaluate(function (node) {
            node.style.outline = '';
            node.style.outlineOffset = '';
        });
    }
    await target.click();
}

/*
 * press_panel(site, name) -> click a button inside the closed panel, through the accessibility tree
 */
export async function press_panel(site, name) {
    const client = await site.context().newCDPSession(site);
    await client.send('DOM.enable');
    await client.send('Accessibility.enable');
    for (let attempt = 0; attempt < 40; attempt++) {
        const { nodes } = await client.send('Accessibility.getFullAXTree');
        for (const node of nodes) {
            if (node.role && ['button', 'textbox'].includes(node.role.value) && node.name && node.name.value === name) {
                const { model } = await client.send('DOM.getBoxModel', { backendNodeId: node.backendDOMNodeId });
                const box = model.border;
                await pause(site, 500);
                await site.mouse.click((box[0] + box[4]) / 2, (box[1] + box[5]) / 2);
                await client.detach();
                return;
            }
        }
        await site.waitForTimeout(100);
    }
    throw new Error('The panel has no button named ' + name + '.');
}

/*
 * panel_text(site) -> the words shown on the page, those in closed panels included
 */
export async function panel_text(site) {
    const client = await site.context().newCDPSession(site);
    const { nodes } = await client.send('Accessibility.getFullAXTree');
    await client.detach();
    const words = [];
    for (const node of nodes) {
        if (node.role && node.role.value === 'StaticText') {
            words.push(node.name.value);
        }
    }
    return words.join(' | ');
}

/*
 * allow_user_scripts(context, id) -> the switch a person turns on once in Chrome
 */
async function allow_user_scripts(context, id) {
    const page = await context.newPage();
    await page.goto('chrome://extensions/?id=' + id);
    await page.evaluate(async function (extension) {
        await chrome.developerPrivate.updateProfileConfiguration({ inDeveloperMode: true });
        await chrome.developerPrivate.updateExtensionConfiguration({ extensionId: extension, userScriptsAccess: true });
    }, id);
    await page.close();
}

/*
 * open_moss(profile, needs_scripts, root = ROOT) -> { context, page, home, worker, problems } with Moss installed;
 * problems collects errors thrown by Moss's own pages. without and extra: browser switches to drop and to add
 */
export async function open_moss(profile, needs_scripts, root = ROOT, without = [], extra = []) {
    const context = await chromium.launchPersistentContext(profile, {
        executablePath: process.env.MOSS_CHROMIUM, channel: process.env.MOSS_CHROMIUM ? undefined : 'chromium', headless: false, viewport: VIDEO ? null : SIZE, ignoreDefaultArgs: without,
        args: [...extra, ...(VIDEO ? ['--window-position=0,0', '--window-size=1280,900'] : []), '--load-extension=' + root, '--disable-extensions-except=' + root],
    });
    const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
    const id = new URL(worker.url()).hostname;
    if (needs_scripts) {
        await allow_user_scripts(context, id);
    }
    const problems = [];
    context.on('page', function (tab) {
        tab.on('pageerror', function (error) {
            // Real websites have errors of their own.
            if (/^(chrome-extension:|http:\/\/127\.0\.0\.1)/.test(tab.url())) {
                problems.push(error.message);
            }
        });
    });
    const page = await context.newPage();
    if (VIDEO) {
        for (const other of context.pages()) {
            if (other !== page) {
                await other.close();
            }
        }
    }
    return { context, page, worker, problems, home: 'chrome-extension://' + id + '/src/dashboard/index.html' };
}
