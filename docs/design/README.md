# Using Moss without losing your place

A student is reading a lecture transcript. They have already selected a sentence and have a minute before the lecture resumes. They want to find their quote tool, keep the selection and know how to get back.

A creator wants to change what the main button says. They should see the actual button change, try it and leave yesterday’s draft intact.

These are design scenarios. The customer study still needs participants.

## The first result, as it really looks

These captures come from the checks with made-up pages, not from a drawing. They are the material for
a new set of store pictures. The pictures in the store are still the older ones.

| Order | Capture | What it has to show |
| --- | --- | --- |
| 1 | [The sample with larger text](first-result/1-sample.png) | the change itself, and **Original** beside **Changed** |
| 2 | [Before the files are made](first-result/2-review.png) | the one website, and that Chrome does not install it |
| 3 | [The preset in the side panel](first-result/3-studio.png) | one value to change, beside the website |
| 4 | [A recipe in Moss Personal](first-result/4-personal.png) | looking first, then deciding |

Still open: a fifth picture with Chrome's own warning and the setup on a computer, a check at the size
of a thumbnail, and a short clip. Somebody else should reproduce the result before any of it is published.

## Find a tool

![Three views of the working toolbar with a 20-tool test library](launcher.png)

These are captures of the installed extension with test data. The sample tools illustrate layout. A fresh install includes two disabled examples.

The first sketch compared a long list with three and four columns. Three columns leave room for names such as **Read aloud**. Six site tools and three favorites fit together. The tray only appears after someone pins a tool. Each icon and caption share a single target.

Select **All extensions** to see the Moss library, including disabled tools. Search by name, folder, site rule or live command. Press **/** to start searching. Use the arrows to change pages outside the search field. **Back** returns to the previous selection. The brand in the top left opens the dashboard.

The launcher keeps script IDs for order and favorites in local storage. It remembers the last tab ID, host and page number in session storage. An icon uses a local drawing, a letter or a supported embedded image. Opening a tile never fetches a remote icon.

[Dark launcher](launcher-dark.png)

## Make one change

| Choose | What happens today |
| --- | --- |
| Hide something | Review an editable rule for sections marked as comments. Add it to Moss, then choose whether to turn it on. Sites with different markup can require an edit. |
| Improve this page | Create a disabled rule to enlarge paragraphs in articles. The rule checks the current origin. |
| Save something | Start a new selection collector project. Review its access in Studio before export. |
| Automate a task | Open a new click recorder project. Review the site match before export. |

The first two choices produce local scripts. A general point-and-click section picker remains in the personal pilot. The second pair creates Studio drafts and needs installation for live browser actions.

## Get to a working example

![The dashboard opens with three working starters](dashboard.png)

Choose a starter to open a separate draft. **Open Studio** returns to the active project. The library keeps import, scripts and modules within reach. The **Scripts and modules** button switches between library and editor on narrow screens.

![A real word counter returning two words in Studio](studio.png)

Try **Count words**, change the action label and leave the field. Use **Where it appears** to add a side panel. The access summary updates as placements change. Expand **Logic** only when the behavior needs to change. Trial text is temporary. **Fields and appearance → Initial value in the export** sets the value that travels with a project. Review this field in older drafts because they may already contain earlier test input.

[Choosing a side panel in dark mode](placement.png) · [Studio at 375 pixels](studio-narrow.png)

## Design decisions

We removed the separate launcher command list, the always-visible row of editing utilities and the second row of competing downloads. Commands live with their tool. Editor utilities live in **More actions**. Studio keeps one primary export and puts other formats in **Project files**. Each move costs a click for some experienced users. Test the frequency of those actions before adding permanent controls.

| Detail | Implementation |
| --- | --- |
| Typography | Native Apple system font where available, then local [Inter](https://rsms.me/inter/) with its [license](../../src/fonts/OFL.txt), then system UI. Generated extensions use available local fonts. Code has a separate monospace stack. |
| Type sizes | Launcher captions 13 px, supporting text 14 px, actions 16 px, heading 20 px. Regular and semibold. |
| Light palette | White surfaces, grouped background `#F2F2F7`, ink `#1C1C1E`, secondary `#606068`, action text `#005FCC`, primary fill `#0064D9`. |
| Dark palette | Surface `#1C1C1E`, background `#0F0F11`, ink `#FAFAFA`, secondary `#B7B7BF`, accent `#7CBBFF` with dark text. |
| Geometry | 368 px launcher, 16 px side insets, 52 px icons, 44 px favorites, 32 px folder previews. Glyphs use a 24-unit grid. The toolbar leaf is supersampled at 16, 48 and 128 px. |
| Motion and focus | Switches take 160 ms. Reduced motion disables transitions. Focus rings and visible text convey position and status. |

The [manager styles](../../src/ui-tokens.css), [generated views](../../src/lib/studio.js) and [shared components](../../src/modules/moss/ui/core.js) ship in different environments. Keep the palette aligned without adding a connection to Moss or a font download to standalone exports.

## Eight checks before the next release

| Check | What to verify |
| --- | --- |
| Grip | A mouse can select the whole name or icon. Pinning needs no drag. |
| Orientation | Site, selected view and pause state remain visible. Back restores the search result. |
| Joins | Keep the three destinations aligned across pages. Inspect the native toolbar as well as a browser tab. |
| Cost of reduction | A new user should still find import and a returning developer should find source files. Time both tasks. |
| Expansion | Add a second placement, a saved group and a custom action. Reopen the project and verify all three. |
| Use while busy | A permission notice leaves navigation available. Confirm the effect of pausing before reloading matching tabs. |
| Repair | Keep source export, Undo, backups and script recovery available. Reopen an older draft and check its initial value. |
| Target size | Check adjacent icons and small controls at 320 px, with a mouse, keyboard, zoom and a coarse pointer. |

## Evidence and limits

The implementation was checked with Node 20.17.0 and Chrome for Testing 159.0.8154.112 on Linux. The [browser suite](../../tools/browser-smoke.mjs) opens the native toolbar with 20 tools, replaces a favorite, searches for a disabled tool, restores focus, pauses and resumes, then verifies a new site rule on a local article. It exercises preview input isolation, 200% zoom, export, reimport and standalone operation.

Manual visual checks covered light and dark, 320 and 375 px widths, desktop, empty, single-item and 100-item libraries, a simulated load failure and a white host page with dark shared controls. The 10,000-item check exercised inventory and lookup in Node only. No timing result from automation measures human ease of use. Apple hardware, screen readers and the planned customer comparison remain unverified.
