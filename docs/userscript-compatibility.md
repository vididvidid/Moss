# DailyScripts and Tampermonkey compatibility

This page says which scripts were tried, in which version, and what they did. It is not a promise
that every userscript works. A script that is not named here was not tested.

## State on 2 January 2027

| Claim | State |
| --- | --- |
| The suite on the scripts below | Passes with Moss 0.2.4 plus the changes in this working copy, Chrome for Testing 151.0.7922.34 on Linux. Before that it stopped at followMe: the test pressed **Saved data** without opening **All options** first. The test now does what a person does. Moss itself was not at fault. |
| Codeforces Print 2.1 | **Do not rely on it for samples.** Lines written with a line-break element or as blocks were joined on paper, so 2 and 3 became 23. This was a fault in the script, also without Moss. |
| Codeforces Print 2.2 | Prints nine ways of writing a sample line for line on made-up pages: by itself, in Moss and as an exported extension. Nobody has compared it with a real problem page yet. |

## One script, three ways

`tools/print-smoke.mjs` runs Codeforces Print by itself, in Moss and as an export, on ten problem
addresses (the seven listed routes and three on a mirror), a profile page and another website.

| | In Moss | Exported |
| --- | --- | --- |
| Access of its own | none, `@grant none` | none, `content_scripts` for its own match rules only |
| One button for each problem | yes | yes |
| Profile page and other websites | untouched | untouched |
| Saved data | none | none |
| Remove it | switch it off or delete it in Home | `chrome://extensions` |

```sh
# The corrected script in all three ways
xvfb-run -a node tools/print-smoke.mjs /path/to/DailyScripts
# An older script file, to see the joined lines
MOSS_ONLY=plain xvfb-run -a node tools/print-smoke.mjs /path/to/old/codeforcesPrint.js --before
```

Held back until a person has done it: comparing a real problem they may use, with formulas,
diagrams and page breaks ([record](verification/print-preview.md)). Until then there is no guide for
coaches, and the browser's own **Print** stays the safe choice.

## Convert a script you may use

1. Check that the license lets you change and share it. Keep its author and license in the header.
2. `node tools/moss.js report script.user.js` shows its files, websites and access.
3. `node tools/moss.js build script.user.js --out ../built` makes the folder. Load it with **Load unpacked** in an empty Chrome profile.
4. Try the same thing in Moss and in the export, and compare. Then remove it again.
5. For the next version run `node tools/moss.js review script.user.js --out ../review --previous ../report.json`. When `new_access` is not empty, decide again: an earlier yes does not cover it.

Moss cannot tell what code does with what it reads. The report leaves that open on purpose.

Tested in Chromium 151 on Linux using an unpacked Moss checkout and a new
browser profile for each run. The scripts were imported through the Moss
dashboard with their original metadata. The live GitHub import dialog found
11 installable scripts in DailyScripts and imported both a `.js` userscript
and a `.moss` script disabled. [DailyScripts revision](https://github.com/vididvidid/DailyScripts/tree/18bd64818048cd200a4dfee1a87b8810968004e8)

## DailyScripts results

| Script | Browser verification |
| --- | --- |
| Codeforces Print | Added one print control and opened a print preview containing the fixture problem. |
| WhatsApp Rotate | Found the fixture media viewer and rotated its image 90 degrees. |
| AiUtil | Rendered the ChatGPT-shaped page controls and registered its menu. |
| YouTube Notes | Exposed its page-world API and opened Gist settings through a Moss menu command. |
| monk | Static mode blocked a fixture page script before it ran, and the settings panel opened. |
| Gmail OTP | Read a synthetic Atom feed through Moss and filled a synthetic verification field. |
| followMe | Recorded and replayed a desktop click, then returned text from a second origin and closed its companion window. Separate fixture scripts verified `GM_split` companion-window data and `GM_device` in Moss and in a standalone export. See [Studio and FollowMe](studio.md#followme). |
| mailForward | Set a synthetic inbox baseline and detected one new message in dry-run mode. The fixture received inbox-list requests only. |
| Fire Button | Per-tab wipe closed the test tab and preserved data at a second origin. Full wipe cleared the disposable profile's seeded data and left one window tab. |

The compatibility run excludes tinkatuff and the repository's loader template.
Page fixtures exercise the listed behaviors. Signed-in site integrations,
account sync, and real mail delivery remain outside these results.

## Additional Tampermonkey scripts

- **A Universal Dark Theme 2.0** applied its theme, registered a legacy menu
  command, and persisted its button preference across reload.
  [Greasy Fork source](https://greasyfork.org/en/scripts/505033-a-universal-dark-theme/code)
- **Dark Mode Toggle 0.3.0** loaded at document start and applied its style
  through modern `GM.addStyle`.
  [Pinned upstream source](https://github.com/Alistair1231/my-userscripts/blob/c55614aabec396e6a1bcfb2d32131ea7e7f9b424/dark-mode-toggle.user.js)
- The [portable fixture](../tests/fixtures/userscripts/portable.user.js)
  covers `@require`, `@resource`, `@exclude-match`, `@noframes`,
  document-start timing, modern Promise-based XHR, and cross-tab value events.

## Reproduce the run

Use the [optional browser tooling](browser-recipes.md#optional-smoke-job)
with OpenSSL installed. Run from the Moss repository root.

```sh
npm run test:userscripts -- /path/to/DailyScripts
npm run test:userscripts -- /path/to/DailyScripts /path/to/tampermonkey-fixtures --fire
```

The second command expects the two external scripts as `universal.user.js`
and `modern.user.js`. Use the original downloads from the sources above. The
tested SHA-256 values were:

| File | SHA-256 |
| --- | --- |
| `universal.user.js` | `4d966192d24cc9bd14fe1953e7bfc23506f36bbf8ade70faafc189b5a42e6e2c` |
| `modern.user.js` | `0161f25be262e56061d7a226b295f71c0b57f2e3d5b610ed68628a88ce29c7d6` |

The run serves synthetic HTTPS mail replies locally, blocks other network
hosts, and removes its profile when it exits. Use `--fire` to exercise the
two wipe actions only inside that disposable profile.
