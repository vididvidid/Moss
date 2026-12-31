# Moss Studio

Select **Open Studio** on the Moss dashboard to resume your active draft.
On first use **Count words** runs a working example. The three illustrated
starters on the dashboard each open a fresh project.

![The word counter in Studio](design/studio.png)

Try the preview with your own text. Trial text stays in the preview. Set
**Fields and appearance → Initial value in the export** to choose the starting
value for recipients. Check this value before sharing an older draft.

1. **Pick a starter.** This replaces the current draft and can be undone. Try a popup, side panel utility, selection collector,
   preferences, a new-tab page, a scheduled check, or a click recorder.
2. Open **Where it appears** to select browser placements. Review the access changes and choose **Apply placements**. One project can use
   several. The preview selector shows what each placement will run.
3. **Customize as needed.** Use **Components** to add pieces or reuse a saved
   layout. Open **Logic** to edit the function. It receives an object with
   `input.text` and can return text, a number, or a boolean. Add another
   action and assign it to a placement when the project needs different behavior.
4. Choose **Export**. Review **Browser access**, download the extension ZIP, extract
   it, and use **Load unpacked** at `chrome://extensions`.

For updates, keep a copy of the previous unpacked folder. Extract the new build
into the same location and select **Reload** on its Chrome extension card.
Use **Earlier versions** under **Project files** to recover a local draft.

The Studio editor works offline. Local projects save automatically. Select
**New project** (+) to start another draft. Under **Project files** (…), choose **Open source** to edit a saved
`studio.json`. **Download source** preserves the visual project. **Download
developer project** includes the editable generator output and a `moss.json`
descriptor for building it from the CLI. For ordinary on-page actions,
**Download .moss** generates a userscript that installs inside the Moss
dashboard.

## Components and placements

Choose a stack or row, plus System, Compact, or Spacious spacing. Use the browser color scheme or force Light or Dark. The catalog
includes sections, text, searchable lists, status notes, help and confirmation
dialogs, progress, toasts, and extra buttons that can use their own actions.
The input may be a text field, text area, toggle, or picker. Use the catalog to
insert groups together, such as instructions and help. Save a layout or select individual parts and save them as a group. Inserting
a group creates fresh component IDs. Action references remain wired when the
destination project has the corresponding actions.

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

### Component behavior

Components live in a view’s form and follow its stack or row layout. A click
on an action button or pressing Enter submits the form. Labelled fields
supply the input. The result is announced as text and does not interpret
HTML. A progress component appears while the action runs and disappears
when it finishes or fails.

| Part | Defaults and behavior |
| --- | --- |
| Heading and section | Start with the extension title or the section label. They have no keyboard stops. |
| Text field, text area, toggle, picker | Start from the sample or saved preference. Each control has a visible label and uses standard browser keyboard handling. |
| Extra action button | Uses the action selected in the component inspector. It disables while that action runs. |
| Searchable list | Filters its own entries on input and reports an empty search. |
| Help and confirmation | Move focus into the dialog on open. Escape dismisses it and returns focus. Confirmation requires a second action before running the handler. |
| Status, progress, and toast | Show text or activity without taking focus. The toast expires after 2.5 seconds. |
| Floating panel and playback controls | Available in the page placement or recorder starter. The panel toggles without adding new listeners, and Escape stops playback. |

The same renderers power the Studio preview and the exports. Replacing a
layout removes its controls and their listeners. The compiler includes
only the selected optional renderers.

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

The optional recorder action receives the step number, coordinates, companion
note, and the last companion result as JSON in `input.text`. Return false
to stop before that click. You can reorder and remove steps, add pauses, wait for page readiness or a
same-document URL change, and undo step edits. To configure a full-page
transition, record a click and add **Wait for next page** with the exact
same-origin destination. Put that wait immediately after the click that
navigates. When the destination loads within five seconds, playback continues
there once. The destination must match the project’s site scope.

### Devices and companion sites

Expand **Automation options** on the recorder starter. Enable **Device
controls** to add a desktop, mobile, or tablet choice to the installed
recorder. Apply the desired view before recording or replaying. Only a build
with this choice includes the debugger permission.

Enter an exact **Companion page URL** and, optionally, a note. Review the URL
and note in **Browser access** before exporting. From the main website panel,
choose **Open companion to record**, make a recording there, then close it.
Create a main-page recording and choose **Add companion step**. Playback
opens the companion, checks its viewport against the saved recording, then
runs the recording and closes the companion. A failed step or cancellation closes the companion too. The note
is only passed to the companion action at the configured destination.
Record the companion in its own window or split so its viewport matches when
you replay it.

### Original followMe userscript

Import the original script through the Moss dashboard. The browser suite
verified desktop recording and replay, plus a cross-site job that opened a
companion, read a value and returned it to the original tab.

- `GM_split` uses a companion window on Chrome 151 in **Auto**. Chrome 159 passed both the **Auto** and explicit **Split** paths. An explicit split request reports an error when the API is unavailable. [Chromium tabs API](https://developer.chrome.com/docs/extensions/reference/api/tabs)
- `GM_device` sets the target tab’s mobile or tablet metrics and touch.
  Install the standalone export of the isolated userscript or build the
  device-enabled Moss manager with the command below. Chrome requires the
  debugger permission at install time. [Chrome permissions](https://developer.chrome.com/docs/extensions/reference/api/permissions#concepts)

```sh
node tools/moss.js manager-with-device --out ../moss-with-device
```

## Share a single logic task

Select an action in **Logic**, enter its expected result for the synthetic
sample, and choose **Copy action task**. The clipboard contains the action ID,
the synthetic input, the expected output, and a command for checking the
source. The task uses the built-in sample even when your draft has saved
different sample text.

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
| Native split | Chrome-only placement | Chrome 159 interface shared with the export | Explicit split and cleanup verified on Chrome 159 |

See the [roadmap](studio-plan.md) for the acceptance checks still open.


## First-time usability check

Use a fresh Chromium profile with Moss loaded. Invite three people who have
never used Studio. Ask each person to start from the Moss dashboard and create
an extension that reports the number of words in a phrase. Let them choose
the placement and test the result before giving any guidance.

Record the time from opening the dashboard to the first correct preview, plus
the time to install the exported extension. Note the first place each person
hesitates and the wording they expected there. The target is a correct preview
in under 60 seconds. The automated smoke test measures the browser steps
separately. It does not count as one of the three independent sessions.
