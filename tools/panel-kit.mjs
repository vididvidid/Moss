'use strict';
/*
 * Reading and pressing things in a real side panel, which Playwright does not show as a page.
 */
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/*
 * open_panel(page, address) -> { run(code), until(code, what), shot(name) } for the side panel whose
 * address fits that pattern
 */
export async function open_panel(page, address) {
    const cdp = await page.context().newCDPSession(page);
    let target = null;
    for (let i = 0; i < 60 && target === null; i++) {
        for (const info of (await cdp.send('Target.getTargets')).targetInfos) {
            if (address.test(info.url)) {
                target = info;
            }
        }
        await page.waitForTimeout(100);
    }
    assert.ok(target, 'the side panel opened');
    const session = (await cdp.send('Target.attachToTarget', { targetId: target.targetId, flatten: false })).sessionId;
    let last = 0;

    /*
     * send(method, params) -> the panel's reply
     */
    function send(method, params) {
        last++;
        const id = last;
        return new Promise(function (resolve) {
            cdp.on('Target.receivedMessageFromTarget', function (event) {
                const reply = JSON.parse(event.message);
                if (event.sessionId === session && reply.id === id) {
                    resolve(reply.result);
                }
            });
            void cdp.send('Target.sendMessageToTarget', { sessionId: session, message: JSON.stringify({ id, method, params }) });
        });
    }

    /*
     * run(code) -> the value of code in the panel, as if the person had pressed something
     */
    async function run(code) {
        const reply = await send('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true, userGesture: true });
        assert.ok(!reply.exceptionDetails, code + ': ' + JSON.stringify(reply.exceptionDetails));
        return reply.result.value;
    }

    /*
     * until(code, what, time = 12000) — wait until code is true in the panel, at most this long
     */
    async function until(code, what, time = 12000) {
        for (let i = 0; i < time / 100; i++) {
            if (await run(code)) {
                return;
            }
            await page.waitForTimeout(100);
        }
        throw new Error(what + ': not so. The panel says: ' + await run('document.body.innerText.slice(0, 400)'));
    }

    /*
     * shot(name) — keep a picture of the panel when MOSS_SHOTS is set
     */
    async function shot(name) {
        if (process.env.MOSS_SHOTS) {
            await page.waitForTimeout(300);
            const picture = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
            await writeFile(join(process.env.MOSS_SHOTS, name + '.png'), Buffer.from(picture.data, 'base64'));
        }
    }
    await until('document.readyState === "complete"', 'The panel loads');
    return { run, until, shot };
}
