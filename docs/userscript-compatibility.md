# DailyScripts and Tampermonkey compatibility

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
| followMe | Recorded and replayed a desktop click, then returned text from a second origin and closed its companion window. Separate fixture scripts verified `GM_split` companion-window data and `GM_device` in standalone and device-enabled Moss. See [Studio and FollowMe](studio.md#followme). |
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
