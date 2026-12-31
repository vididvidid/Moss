# Moss Studio · implementation plan

**Goal** — A first-time developer chooses where an extension appears, tries a working example, then edits one function. Moss owns layout, browser wiring, persistence and packaging. The first session works offline without an account, AI, Node, MCP or browser automation.

[Open the interactive design sketch](studio-sketch.html) locally in a browser. It illustrates the first decision and uses sample data. The implemented workflow and verification status are in the [Studio guide](studio.md).

## The first minute

1. Click **New extension**. See **Where should it appear?** with small browser illustrations. Popup is already selected. A complete working example appears alongside it.
2. Choose **Side panel**. The same example moves to the browser edge. Choose **Right-click menu** and the preview shows selected text with an action beside it. No empty canvas.
3. Click **Use this layout**. Rename the action, choose a built-in behavior or open **Logic**. Try the example with sample input before granting site access.
4. Click **Test** to see what can run in Moss and what needs a standalone build. Click **Export** to review access and download the ZIP. Explain how to extract it and load unpacked.

Measure time to the first successful preview separately from time to install. Target under 60 seconds for the preview with three first-time testers. Observe without coaching. If two get stuck at the same step, simplify it before adding more choices.

## Design direction

Show the actual result of each decision. Give the preview most of the space. Use one primary action per screen, system type, warm neutral surfaces, clear dark text and a single moss green accent. Avoid nested toolbars. Keep **Undo** visible. Put permissions beside the choice that causes them. Never hide an error behind Advanced.

| Starting choice | Default example | What the developer changes |
| --- | --- | --- |
| Toolbar popup | Count a sample phrase | Function that returns the result |
| Side panel | Persistent notes list | Save and filter actions |
| Right-click menu | Save selected text | Selection handler and menu label |
| On the page | Floating play button and panel | Site scope and play action |
| Settings page | Remember a preference | Fields and defaults |
| More | New tab, keyboard shortcut, scheduled task, toolbar click | Trigger or full-page view |

Keep **placement**, **appearance**, and **behavior** independent. Start with System, Compact and Spacious appearance presets. Use the system color scheme with an override. A menu uses browser styling. A keyboard shortcut needs no layout. Offer **Add another place** after the first success. One action can have several triggers. Explain conflicts before changing anything, such as a toolbar click handler competing with a popup.

The editor has **Layout**, **Logic** and **Test** views. In Layout, click a control in the preview to edit its label, value binding and action in a contextual inspector. Add via a small searchable list. Reorder with buttons or keyboard. In Logic, show the selected action, its inputs, output and a runnable sample. In Test, show the last event, result and a fix for any error. Keep the same preview and selection across all three.

## What a developer owns

Example proposed handler for a button or selected-text menu. Moss supplies a string from a field or the selection and binds the returned string to a result label.

```js
'use strict';

/*
 * count_words(input) -> display text
 */
function count_words(input) {
    const text = input.text.trim();
    const count = text === '' ? 0 : text.split(/\s+/).length;
    return count === 1 ? '1 word' : count + ' words';
}
```

Keep project source portable. A proposed **studio.json** stores version, stable IDs, places, controls, triggers, bindings, theme, site scope and sample inputs. Keep user functions in **actions/**. Generate the existing [version 1 project](../examples/selection-collector/moss.json) and supporting files into a separate output tree. Keep existing hand-authored projects and scripts working unchanged. Open existing scripts in the current editor with a capability report. Never pretend arbitrary JavaScript can be losslessly converted to visual blocks.

Use one browser-compatible compiler for the dashboard and CLI. Extract pure project validation and assembly from [moss-project.js](../tools/moss-project.js). Keep filesystem access in Node. Use existing [UI modules](shared-ui.md), [recipes](browser-recipes.md), bundler, ZIP writer and permission planner. Extension pages use packaged scripts. Preview authored logic only in a separate restricted sandbox with sample inputs, no extension API bridge, no network, bounded execution and validated output rendered as text. Never evaluate user code in the dashboard or worker.

## Implementation and verification

| Area | Current result |
| --- | --- |
| Project setup | Studio opens from the dashboard, saves separate local drafts, and supports undo, redo, source import, and three export formats. |
| Actions | One default function is ready to edit. Stable IDs bind additional functions to individual placements. The compiler removes unused bodies. |
| Components | Ordered controls, stack and row, spacing presets, section, list, help dialog, status, progress, reusable groups and saved layouts. |
| Browser wiring | Popups, side panels, context menus, on-page panels, settings, new tabs, shortcuts, toolbar clicks, schedules, capability permissions, and explicit advanced connections. |
| Selection collector | A real browser shortcut saved test content. The popup displayed it and settings cleared it. |
| Recorder | Click capture, saved steps, edits and undo, pauses, bounded waits, a user-authored check before each click, same-origin navigation replay, and side-panel control. |
| FollowMe | Original userscript returned a reading across two sites. Standalone and manager fixtures exercised device metrics and scoped companion data. |
| Access and source | Preview isolates actions. Exported source can install as an on-page Moss script, build as a standalone ZIP, or open as an editable Moss project. |

See the [Studio guide](studio.md) for the supported combinations.

### Browser acceptance observations

- Chrome for Testing 151 exercises the companion-window fallback. Chrome for
  Testing 159.0.8154.112 exercised automatic and explicit native split, scoped
  payload delivery, cancellation, and tab cleanup. The old-browser explicit
  request reports the unavailable API.
- The original FollowMe script with synthetic fixture pages returned the
  remote value, and recovered from cancellation, a failed child, and the
  companion closing even before navigation completed.
- Studio applied mobile emulation and restored desktop in the installed
  recorder. Its companion received the configured note and completed a saved
  workflow. Desktop-only recorder builds excluded debugger access.
- The fresh-profile automated first-preview check measured 274–318 ms from
  selecting **+ Extension** to visible output across repeated runs on Chrome 159.
  This excludes user reading time. The independent first-time-user sessions
  in 1.9 still need people to run them.
- The browser tests use a fixture for blocked network, forged sandbox
  messages, keyboard modal focus, cross-view preference storage, missing
  native hosts, and scheduled worker wakeup. The two suites and unit tests can
  be repeated from the repository root with the existing npm commands.

## Delivery order

Check an item only when its acceptance criteria have been observed. Record the command or browser observation with the commit. Split larger items by fixture, implementation and browser verification. Keep the last working build on failure.

### 1 · Ship one popup end to end

- [x] **1.1** Save a word-count project fixture and expected output for empty, single-word and multiline input. Reject duplicate IDs and missing handlers with field paths.
- [x] **1.2** Separate shared project validation from Node file reads. Compare the selection collector file list and manifest before and after.
- [x] **1.3** Compile the fixture to a popup with a field, button and result. Load unpacked and get “2 words” from “hello moss” with no host or API permissions.
- [x] **1.4** Add New extension alongside New script. Create a local draft from the popup example. Reload the dashboard and recover the draft.
- [x] **1.5** Render the sample with the shared controls. Change a label, undo and redo it. Verify the preview and export agree.
- [x] **1.6** Add the isolated action test runner. Test blocked network, forged messages, runaway code and markup returned as text. A failed test must leave the editor usable.
- [x] **1.7** Open Logic on the count function. Edit the result and rerun. Point syntax errors to the authored line and preserve the last valid preview.
- [x] **1.8** Download source and standalone ZIP separately. Reopen source offline, rebuild and compare output. Load the ZIP contents with Moss disabled and repeat 1.3.
- [ ] **1.9** Run the first-minute test above and record times and points of confusion.

**Release gate** — A newcomer can change a real toolbar popup without editing HTML, a manifest or a message listener.

### 2 · Let one action appear in several places

- [x] **2.1** Introduce a placement registry with preview, allowed controls, trigger, output entries and access reasons. Move popup into it without changing 1.3.
- [x] **2.2** Add a real side panel. Switch popup to panel and back. Preserve the handler and remove unused files and permissions.
- [x] **2.3** Bind the same action to a selection menu. Display its result in a scoped page toast on supported pages. Check empty selection and restricted pages.
- [x] **2.4** Add an on-page button and panel using the existing isolated UI. Require an explicit site match. Test hostile CSS, unmount and remount.
- [x] **2.5** Generate an options form and storage binding. Open two views, change a preference and verify both update once after worker restart.
- [x] **2.6** Add another place to the same project. Route stable action IDs through a validated dispatcher. Reject unknown actions, unexpected senders and malformed input.
- [x] **2.7** Add shortcut and toolbar-click triggers separately. Test conflicts, unassigned shortcuts and removal. Never silently replace another trigger.
- [x] **2.8** Rebuild the selection collector visually. Save via menu and shortcut, view in popup and panel, clear via settings. Compare permissions to the existing example.

### 3 · Make reusable parts predictable

- [x] **3.1** Give each component a catalog entry with defaults, allowed parents, inputs, events, focus behavior, cleanup and live sample. Start with button, text and field.
- [x] **3.2** Add stack, row and section layouts. Verify narrow popup, wide panel, long labels, keyboard reordering and 200% zoom without clipped actions.
- [x] **3.3** Wrap toast, modal, form, settings and floating button individually. Check focus return, duplicate listeners and disposal in the existing UI preview.
- [x] **3.4** Add toggle, picker, list, status and progress one per commit. Include empty, loading, error and disabled examples as applicable.
- [x] **3.5** Apply appearance presets via shared tokens. Verify dark mode, visible focus, reduced motion and legible contrast on each surface.
- [x] **3.6** Save a group as a reusable part. Insert it twice with independent IDs. Undo removal and restore the bindings. Warn before deleting a referenced action.
- [x] **3.7** Provide ready-made groups for search and list, settings, confirmation, and playback controls. Verify unused parts stay out of bundles.

### 4 · Support the original followMe script

This track can start independently after 1.8. Pin [followMe 0.4.0](https://github.com/vididvidid/DailyScripts/tree/18bd64818048cd200a4dfee1a87b8810968004e8/followMe). [Desktop record and replay already passed](userscript-compatibility.md). Its missing grants require real browser work. A side panel containing developer UI cannot substitute for a second website.

- [x] **4.1** Preserve the unchanged desktop smoke test. Add separate failing fixtures for device mode and a job between two local origins. Keep unsupported warnings until each adapter works.
- [x] **4.2** Prototype browser support in a disposable profile. Record supported versions, permissions, prompts, reload behavior, native split availability and limits. Reject unsupported requests explicitly.
- [x] **4.3** Add grant checks in the planner, runtime and privileged host for each API separately. Bind calls to the invoking script and tab. Deny undeclared, forged and page-originated requests. Test denial without breaking desktop playback.
- [x] **4.4** Implement GM_device.get, set and clear for the current tab. Match mobile and tablet mode, orientation and returned width and height. Verify actual page viewport and touch behavior across reload. Require explicit consent for any debugger access.
- [x] **4.5** Restore normal view on clear, detach, disable and close. Test interrupted sessions, another debugger already attached and independent tabs. Never detach someone else's session.
- [x] **4.6** Implement GM_split.open, isOpen and close for left and right companion windows. Restrict control to owned handles. Test manual close, blocked URLs and cleanup.
- [x] **4.7** Support explicit split only when verified available. For auto, disclose a window fallback. Never silently downgrade an explicit split request. Report native split as pending if blocked.
- [x] **4.8** Deliver GM_split.data().data.followme_job in the intended child only, scoped to script, tab and approved destination. Preserve the envelope through worker restarts. Test redirects, unrelated scripts, repeated reads, timeout and expiry.
- [x] **4.9** Run the original script across two fixture sites. Return a value through its existing GM storage path exactly once. Repeat with cancellation, failed child and manual closure. Check no stale job or window survives.
- [x] **4.10** Repeat device and handoff checks in a standalone export. Compare permissions and consent with manager mode. Keep unsupported combinations visible in both reports.

### 5 · Build a followMe-style extension visually

- [x] **5.1** Compose a Play, Record, Stop group with status and step list. Disable invalid actions while recording or playing. Mount in a page panel and side panel.
- [x] **5.2** Add a visible recording indicator and a stop shortcut. Record deliberate clicks only on a chosen fixture site. Skip sensitive fields and never collect typed secrets.
- [x] **5.3** Bind a saved step list to local state. Reopen, reorder, remove and undo. Flag changed viewport dimensions before pixel playback.
- [x] **5.4** Add click, pause, wait for page and wait for URL separately. Test cancellation and timeout at each step, including navigation. Resume without duplicate clicks.
- [x] **5.5** Add device choice and a companion-site step using phase 4. Show the destination and data being shared. Keep desktop-only projects free of these permissions.
- [x] **5.6** Save as an Automation starter. Create a second extension from it, change only the play handler, export and replay offline on the fixtures.

### 6 · Extend and maintain the catalog

- [x] **6.1** Add new-tab and scheduled starters individually using the existing recipes. Verify browser overrides and worker wake-up in a clean profile.
- [x] **6.2** Expose optional download, request rules and offscreen parsing as separate capabilities. Show an access diff before enabling each. Test denial or missing support.
- [x] **6.3** Keep external and native messaging in Advanced. Require explicit trusted destinations and show missing companion setup. Reuse each recipe's negative test.
- [x] **6.4** Let the CLI check and build saved Studio source. Verify dashboard and CLI outputs match offline. Include version migration and rollback fixtures.
- [x] **6.5** Add Copy task for one selected handler with its input, expected result and test command. Exclude saved values, page contents, tokens and browsing history. Apply an edit manually and rerun without an AI service.
- [x] **6.6** Run npm test, npm run check, both browser suites and a manual keyboard pass. Publish a matrix separating sample preview, running inside Moss and standalone Chromium support.

**Scope boundary** — A preview of a toolbar or browser menu is a simulation until tested in Chromium. Native placements belong to the installed extension. Studio must label this distinction and preserve the existing fast path for ordinary userscripts.
