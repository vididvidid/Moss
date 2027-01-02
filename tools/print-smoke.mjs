'use strict';
/*
 * Printing a problem with DailyScripts' codeforcesPrint.js: what is on the page is on the paper.
 * The same script runs by itself, in Moss, and as an extension that Moss exported. All addresses
 * are answered here with made-up problems; Codeforces itself is never asked.
 *
 *     node tools/print-smoke.mjs <folder of DailyScripts or a script file> [--before]
 *
 * --before: expect the joined lines of version 2.1, to show the difference
 * MOSS_ONLY=plain,moss,export   only those ways; otherwise see demo-kit.mjs
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFile, mkdtemp, rm, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { problem_page, SAMPLES } from '../tests/fixtures/samples.mjs';
import { open_moss, ROOT } from './demo-kit.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.MOSS_PLAYWRIGHT || 'playwright');
const BEFORE = process.argv.includes('--before');
if (!process.argv[2]) {
    throw new Error('Usage: node tools/print-smoke.mjs <folder of DailyScripts or a script file> [--before]');
}
const given = resolve(process.argv[2]);
const SCRIPT = (await stat(given)).isFile() ? given : join(given, 'codeforcesPrint/codeforcesPrint.js');
const temp = await mkdtemp(join(tmpdir(), 'moss-print-'));

// [path, problems on that page]; 0: the script has nothing to do there
const ROUTES = [
    ['https://codeforces.com/problemset/problem/1/A', 1], ['https://codeforces.com/contest/1/problem/A', 1], ['https://codeforces.com/contest/1/problems', 2],
    ['https://codeforces.com/gym/1/problem/A', 1], ['https://codeforces.com/gym/1/problems', 2],
    ['https://codeforces.com/group/abc/contest/1/problem/A', 1], ['https://codeforces.com/group/abc/contest/1/problems', 2],
    ['https://m1.codeforces.com/problemset/problem/1/A', 1], ['https://m1.codeforces.com/group/abc/contest/1/problem/A', BEFORE ? 0 : 1], ['https://m1.codeforces.com/group/abc/contest/1/problems', BEFORE ? 0 : 2],
    ['https://codeforces.com/profile/someone', 0], ['https://outsider.test/problemset/problem/1/A', 0],
];

/*
 * answer(context) — every website shows problems, also where the script should stay away
 */
async function answer(context) {
    await context.route(/^https:/, async function (route) {
        await route.fulfill({ contentType: 'text/html', body: problem_page(/problems$/.test(route.request().url()) ? 2 : 1) });
    });
    await context.addInitScript(function () { window.print = function () { window.printed = true; }; });
}

/*
 * lines_in(page, selector) -> how many lines people see in each of these parts. Their height is
 * measured, because innerText counts an empty block twice.
 */
function lines_in(page, selector) {
    return page.evaluate(function (wanted) {
        const out = [];
        for (const pre of document.querySelectorAll(wanted)) {
            out.push(Math.round(pre.getBoundingClientRect().height / parseFloat(getComputedStyle(pre).lineHeight)));
        }
        return out;
    }, selector);
}

/*
 * check_pages(context, by_itself) — one button for each problem, and the samples line for line
 */
async function check_pages(context, by_itself) {
    for (const [url, problems] of ROUTES) {
        if (by_itself && problems === 0) {
            continue; // match rules are the work of whatever runs the script
        }
        const page = await context.newPage();
        await page.goto(url);
        if (by_itself) {
            await page.addScriptTag({ path: SCRIPT });
        }
        const buttons = page.locator('.cf-icpc-print-btn');
        if (problems === 0) {
            await page.waitForTimeout(400);
        } else {
            await buttons.first().waitFor();
        }
        assert.equal(await buttons.count(), problems, url);
        if (problems > 0) {
            const shown = await lines_in(page, '.problem-statement:first-of-type pre');
            const [paper] = await Promise.all([page.waitForEvent('popup'), buttons.first().click()]);
            await paper.locator('.icpc-samples').waitFor();
            const printed = await paper.evaluate(function () {
                const out = [];
                for (const pre of document.querySelectorAll('.icpc-samples pre')) {
                    out.push(pre.innerText);
                }
                return out;
            });
            const wanted = [];
            for (const { text, joins } of SAMPLES) {
                const line = BEFORE && joins !== '' ? joins : text;
                wanted.push(line, line);
            }
            assert.deepEqual(printed, wanted, url);
            if (!BEFORE) {
                assert.deepEqual(await lines_in(paper, '.icpc-samples pre'), shown, 'as many lines as on the page');
            }
            assert.equal(await paper.locator('.icpc-title').textContent(), 'Problem 1');
            await paper.close();
        }
        await page.close();
    }
}

/*
 * open_plain(name, extension) -> a browser with that unpacked extension or with none
 */
async function open_plain(name, extension) {
    return chromium.launchPersistentContext(join(temp, name), {
        executablePath: process.env.MOSS_CHROMIUM, channel: process.env.MOSS_CHROMIUM ? undefined : 'chromium', headless: false,
        args: extension === '' ? [] : ['--load-extension=' + extension, '--disable-extensions-except=' + extension],
    });
}

const WAYS = {
    plain: async function () {
        const context = await open_plain('plain', '');
        return { context, by_itself: true };
    },
    moss: async function () {
        const { context, page, home } = await open_moss(join(temp, 'moss'), true);
        await page.goto(home);
        await page.locator('#import-file').setInputFiles(SCRIPT);
        await page.waitForFunction(function () { return document.querySelector('#code') && document.querySelector('#code').value.includes('ICPC'); });
        await page.locator('#enabled').check();
        await page.evaluate(function () { return chrome.runtime.sendMessage({ type: 'sync.wait' }); });
        return { context, by_itself: false };
    },
    export: async function () {
        const source = join(temp, 'print.user.js');
        await copyFile(SCRIPT, source);
        const folder = join(temp, 'exported');
        execFileSync(process.execPath, [join(ROOT, 'tools/moss.js'), 'build', source, '--out', folder]);
        return { context: await open_plain('export', folder), by_itself: false };
    },
};
const only = process.env.MOSS_ONLY ? process.env.MOSS_ONLY.split(',') : Object.keys(WAYS);
try {
    for (const name of only) {
        assert.ok(Object.hasOwn(WAYS, name), 'Unknown part in MOSS_ONLY: ' + name);
        const { context, by_itself } = await WAYS[name]();
        try {
            context.setDefaultTimeout(8000);
            await answer(context);
            await check_pages(context, by_itself);
        } finally {
            await context.close();
        }
        console.log((BEFORE ? 'seen Lines are joined on paper: ' : 'ok   Every line is on paper as on the page: ') + name);
    }
} finally {
    await rm(temp, { recursive: true, force: true, maxRetries: 5 });
}
