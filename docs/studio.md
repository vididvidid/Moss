# Moss Studio

Open the dashboard and select **+ Extension**. The word counter opens with
sample text and a working action. Choose a different starter or add browser
placements using the checkboxes. Use **Components** to add instructions and
reorder controls. Save a layout and apply it to another draft without copying its JavaScript or browser access. Choose a text field, text area, toggle or picker for the action input. Use **Logic** to edit the action body. It receives
`input.text` and returns a string, number or boolean. Press the action button
to try it with the current text.

**Download source** saves an editable `studio.json`. Studio keeps one local
draft and can open a saved source file. **Export extension** downloads a ZIP.
Extract the ZIP before selecting **Load unpacked** at `chrome://extensions`.

## Placements

| Choice | Export behavior |
| --- | --- |
| Toolbar popup | Opens from the toolbar icon. |
| Side panel | Opens from the browser side panel. A panel-only extension can open it from its toolbar icon. |
| Right-click menu | Runs on selected text on web pages and briefly displays the result. |
| On the page | Mounts a panel on the specified HTTP or HTTPS match. |
| Settings page | Saves the last submitted input in extension storage and updates other open views. |
| New tab | Opens the form when you create a new tab. |
| Keyboard shortcut | Runs on the current selection. Assign the shortcut at `chrome://extensions/shortcuts`. |
| Toolbar click | Runs directly from the toolbar icon. This and the popup share the same browser action. |
| Scheduled task | Runs every 15 minutes against the saved sample and stores its last result. |

The click recorder is an on-page starter. It stores click positions and short
delays locally, and replays them within the recorded viewport size. Press
**Escape** or **Stop** to cancel. Playback stops when the tab is hidden or
the URL or viewport changes. The recorder accepts ordinary pointer clicks on
page content and skips text-entry controls. Its playback emits synthetic
clicks, which some websites ignore.

## Offline build

```sh
node tools/moss.js check examples/studio-word-counter/studio.json
node tools/moss.js build examples/studio-word-counter/studio.json --out ../word-counter
node tools/moss.js report examples/studio-word-counter/studio.json
```

The dashboard and CLI use the same compiler. The Studio editor and these
commands run locally. **Copy action task** copies a description that uses
synthetic input, suitable for a person or an assistant.

## FollowMe

The original followMe userscript can be imported through the Moss dashboard.
Desktop recording and replay were verified against the pinned DailyScripts
checkout. In the same test, the original script opened a second origin,
read the fixture text, returned it to the parent and closed the companion.
Separate browser fixtures cover device emulation and origin isolation.

- **Another site** uses `GM_split`. In **Auto**, Chrome 151 opens a separate
  companion window. Moss tries native split on Chrome builds that expose the
  Chrome 155 split APIs. Explicit **Split** requests report an error when the
  browser cannot split. Data is readable by the same script in the assigned
  top-level tab and destination origin for up to 30 minutes. See the
  [Chromium tabs API](https://developer.chrome.com/docs/extensions/reference/api/tabs).
- **Mobile or tablet** uses `GM_device` to set viewport metrics and touch in
  that tab. Install the device-enabled manager below, or install the standalone
  export of an isolated script that grants `GM_device`. Chrome requires the
  debugger permission at install time. See the
  [Chromium permissions API](https://developer.chrome.com/docs/extensions/reference/api/permissions#concepts).

```sh
node tools/moss.js manager-with-device --out ../moss-with-device
```

Load that folder unpacked, enable **Allow User Scripts** in its extension
details and import followMe there. The device-enabled manager is a separate
installation with its own scripts and settings.

## Verification and remaining work

The Chromium suite exercises a sandboxed action, blocked network requests,
runaway-action recovery, standalone popup export, click record and replay,
companion payload isolation, mobile and tablet viewports, and recovery when
disabling the script. Chrome 155 native split and followMe's cross-site cancellation paths still
need end-to-end browser verification.

The [roadmap](studio-plan.md) also tracks the larger component library, reusable
groups, multi-action projects, the broader capability catalog and visual
automation across navigation and companion sites.
