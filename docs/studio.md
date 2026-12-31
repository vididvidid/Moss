# Moss Studio

Open the Moss dashboard and select **+ Extension**. The word counter opens
with sample text and a working action button. Most projects start with four
choices.

1. **Pick a starter.** Try a popup, side panel utility, selection collector,
   preferences, a new-tab page, a scheduled check, or a click recorder.
2. **Choose where it appears.** Select browser placements. One project can use
   several. The preview selector shows what each placement will run.
3. **Customize as needed.** Use **Components** to add pieces or reuse a saved
   layout. Open **Logic** to edit the function. It receives an object with
   `input.text` and can return text, a number, or a boolean. Add another
   action and assign it to a placement when the project needs different behavior.
4. **Export.** Review **Browser access**, download the extension ZIP, extract
   it, and use **Load unpacked** at `chrome://extensions`.

The Studio editor works offline. Local projects save automatically. Select
**New project** to start another draft, or **Open source** to edit a saved
`studio.json`. **Download source** preserves the visual project. **Download
developer project** includes the editable generator output and a `moss.json`
descriptor for building it from the CLI. For ordinary on-page actions,
**Download .moss** generates a userscript that installs inside the Moss
dashboard.

## Components and placements

Choose a stack or row, plus System, Compact, or Spacious spacing. Use the browser color scheme or force Light or Dark. The catalog
includes sections, text, lists, status notes, help dialogs, and action progress.
The input may be a text field, text area, toggle, or picker. Use the catalog to
insert groups together, such as instructions and help. A saved layout can
be applied to another project independently of its logic and site access.

| Choice | Export behavior |
| --- | --- |
| Toolbar popup | Opens from the toolbar icon. |
| Side panel | Opens from the browser side panel. A panel-only extension can open it from the toolbar icon. |
| Right-click menu | Runs on selected web-page text and displays the result briefly. |
| On the page | Mounts the panel on the specified HTTP or HTTPS match. Standard on-page actions can also run inside Moss as `.moss` userscripts. |
| Settings page | Saves the last submitted input and updates the other open extension views. |
| New tab | Opens the form on a new tab. |
| Keyboard shortcut | Runs on the current selection. Set a suggested key in Studio and inspect the assignment at `chrome://extensions/shortcuts`. |
| Toolbar click | Runs from the toolbar icon. The popup uses the same browser action, so Studio asks you to choose one. |
| Scheduled task | Runs every 15 minutes against the saved sample and keeps its last result locally. |

## Capabilities

Enable capabilities only for the project that needs them. Studio lists the
resulting browser access and shows the corresponding action methods.

| Capability | Supported input or behavior |
| --- | --- |
| Local collection | `await studio.append(text)`, `await studio.entries()` and `await studio.clear()`. |
| Download text | `await studio.download(text)` after the user selects **Allow downloads** in an installed extension view. |
| Read an HTML title | `await studio.title(html)` uses a restricted local parser. |
| Block one image URL | Adds a static rule that blocks only the exact URL entered in Studio. |
| Native companion | `await studio.native(text)` sends `{ text }` to the named native host. The host must be installed separately and authorize the extension ID. |
| Website messages | One trusted HTTPS origin can use `chrome.runtime.sendMessage(extensionId, { type: 'moss-studio-action', text })`. The configured action replies with `{ ok: true, value }` or an error. |

The isolated editor preview uses synthetic values and can't call browser
capabilities. The installed extension runs the real APIs. Use a browser
extension view or event when the project needs privileged operations. See
[Chrome external messages](https://developer.chrome.com/docs/extensions/develop/concepts/messaging#external-webpage)
and [Chrome native messaging](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging).

## Automation

The **Click recorder** starter mounts a page panel. You can add a side panel to
control recording and playback in the selected website tab. Moss stores
positions and delays locally, ignores text-entry controls, and checks that the
viewport still matches. **Escape** or **Stop** cancels the run. Playback uses
synthetic clicks, which some sites ignore.

The optional recorder action receives the step number and coordinates as JSON. Return false to stop before that click. You can reorder and remove steps, add pauses, wait for page readiness or a
same-document URL change, and undo step edits. To configure a full-page
transition, record a click and add **Wait for next page** with the exact
same-origin destination. Put that wait immediately after the click that
navigates. When the destination loads within five seconds, playback continues
there once. The destination must match the project’s site scope.

### Original followMe userscript

Import the original script through the Moss dashboard. The browser suite
verified desktop recording and replay, plus a cross-site job that opened a
companion, read a value and returned it to the original tab.

- `GM_split` uses a companion window on Chrome 151 in **Auto**. The native
  split path requires Chrome 155 split APIs. An explicit **Split** request
  reports an error if unavailable. [Chromium tabs API](https://developer.chrome.com/docs/extensions/reference/api/tabs)
- `GM_device` sets the target tab’s mobile or tablet metrics and touch.
  Install the standalone export of the isolated userscript or build the
  device-enabled Moss manager with the command below. Chrome requires the
  debugger permission at install time. [Chrome permissions](https://developer.chrome.com/docs/extensions/reference/api/permissions#concepts)

```sh
node tools/moss.js manager-with-device --out ../moss-with-device
```

## Run Studio from the CLI

```sh
node tools/moss.js check examples/studio-word-counter/studio.json
node tools/moss.js build examples/studio-word-counter/studio.json --out ../word-counter
node tools/moss.js report examples/studio-word-counter/studio.json
```

For a downloaded developer project, build the generated `moss.json`. Edit
`studio.json` in Studio to generate it again. The generated files are an
escape hatch for extension APIs and layouts that need hand-written wiring.

## Verification matrix

| Workflow | Studio preview | Moss manager | Standalone Chromium |
| --- | --- | --- | --- |
| Standard action | Runs with sample data | On-page `.moss` export | Runs on selected placements |
| Browser capability | Synthetic examples only | Separately authored userscripts | Packaged into the project |
| Click recorder | Controls shown | Import the original followMe script | Recorder panel and optional side panel |
| Cross-origin job and mobile viewport | Use fixture data when editing | Verified with followMe and device API fixtures | Verified with separate browser fixtures |
| Native split | Browser-dependent | Chrome 155 path pending verification | Chrome 155 path pending verification |

See the [roadmap](studio-plan.md) for the acceptance checks still open.
