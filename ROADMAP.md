# Moss implementation backlog
Next project · [Moss Studio visual builder and followMe compatibility plan](docs/studio-plan.md)

**First usable result** — Turn [page-toast](examples/page-toast/README.md) into a loadable Chromium extension from the terminal. Edit one line, rebuild, reload, and see the new toast. Run this loop offline with Node and Chromium.

**Start here** — Run repository commands from the root of the Moss checkout. The [local example](examples/page-toast/README.md) and [task template](docs/extension-task-template.md) are included here.

Each checkbox is one iteration. Pick one, make the smallest change that passes its check, and record the command or browser observation beside it. Aim for 15–45 minutes per item once prerequisites are present. Split anything larger. A checked box means its stated result was observed. All CLI names and project fields below are proposals until implemented.

| If you want to… | Follow these steps |
| --- | --- |
| Build your first extension | A → B |
| Iterate quickly offline | B → C |
| Reuse UI on any site | A → D |
| Make a popup, options page and worker cooperate | B + D → E |
| Add a specific browser feature | E → pick one F recipe |
| Review what an extension ships | B → G, then repeat for E |
| Give an assistant a small, testable task | H1 now, then H2–H6 as commands land |

## A · Establish the reference behavior

- [x] **A1** Restore the [Moss source](https://github.com/vididvidid/Moss) alongside these files. Record the revision or archive identifier. Confirm the root manifest, package scripts, style guide, bundler and exporter exist.
- [x] **A2** Serve the fixture using the [example instructions](examples/page-toast/README.md). Open the exact URL in a clean Chromium profile. Click **Show toast** and confirm the bare page has no toast.
- [x] **A3** Record Node and Chromium versions. Run `npm test` and `npm run check` separately. Capture existing failures so a later change can be compared against them.
- [x] **A4** Load Moss unpacked and import the example. Enable it and reload. Confirm one click gives one toast. Disable and reload, then confirm the toast disappears.
- [x] **A5** Export from the dashboard. Save the manifest and sorted ZIP entry names as the comparison for B6. With Moss disabled, load the unpacked export and repeat A4’s positive check.
- [x] **A6** Time one dashboard edit from changing the message to seeing it in Chromium. Record the reload steps and elapsed time for C6.

### Phase A results

| Step | Observed |
| --- | --- |
| A1 | Verified clean checkout at `Moss/` on `f2b7b09`. All five expected files are present. |
| A2 | Served the fixture at the exact loopback URL and verified that pressing the button in a clean Chromium profile produced no toast. |
| A3 | Node 20.17.0 and Chrome for Testing 151.0.7922.34. All 49 tests and `npm run check` passed after access was restored. |
| A4 | Imported the example in the dashboard, enabled it, and observed exactly one toast per click. Disabled it and verified the toast was absent on the next page load. |
| A5 | Downloaded the dashboard ZIP, validated its archive, and loaded the folder containing its manifest in a fresh Chromium profile. One click produced one toast with only the exported extension installed. The manifest targets only the fixture and adds no API or host permissions. The reference manifest and ZIP entry list are checked in under `tests/fixtures/page-toast/`. |
| A6 | Editing the message in the dashboard, saving, waiting for registration, reloading the fixture, and clicking the button took 529 ms in one automated local run. The measurement includes a 200 ms observation delay and excludes human typing time. |

## B · Build one existing script before adding generators

Use `examples/page-toast/page-toast.moss` as the input for each step. Start with the repository’s existing Node test setup. Use the dashboard’s defaults and module resolution rules.

- [x] **B1** Trace the dashboard export call into `src/lib/exporter.js`. Write a test that invokes the same entry point with the example. Verify it returns a manifest and the referenced content script. The dashboard calls `export_extension` from `refresh_export`. The test matches the Phase A manifest and checks the bundled toast text.
- [x] **B2** Add `node tools/moss.js check <file>` using the existing header parser. The sample exits 0. A missing file exits nonzero and names its path.
- [x] **B3** Remove the closing header marker in a temporary copy. Make `check` point to the opening line and suggest the missing marker. Restore it and rerun successfully.
- [x] **B4** Connect `check` to the existing bundle planner. Change the toast import to a nonexistent module. Verify the error names the module and import line. Restore the original import.
- [x] **B5** Add `build <file> --out <dir>` using B1. Build into a fresh directory and confirm every content script path in the manifest exists.
- [x] **B6** Compare B5 with A5 for the same effective settings. Check filenames, match patterns, host access and permissions. Load the CLI output with Moss disabled and verify one toast per click.
- [x] **B7** Force a failed rebuild with B4’s broken import. Confirm the previous working output still loads and unrelated files survive. Fix the import and verify a successful retry.
- [x] **B8** Add `init page-toast <dir>` using the checked-in starter. Check and build the generated file. Repeat init in the same directory and verify an edited file survives.
- [x] **B9** Repeat init → check → build → load in a fresh directory without internet access. Record elapsed time and command count. Target under five minutes from an available checkout to the first toast. The three CLI commands and the local browser smoke test took 1.27 seconds in a fresh checkout with only loopback networking.

**Stop and evaluate after B9.** If setup takes more than five minutes, time the slowest step separately and fix it before adding more starters.

## C · Shorten the edit loop

- [x] **C1** Add `dev <file> --out <dir>` to rebuild on save. Change the message twice. Confirm the final output contains the latest text and the terminal prints the reload step.
- [x] **C2** Watch imported local modules. Edit one helper and confirm the output updates once. Leave the output directory alone for ten seconds and confirm no rebuild loop.
- [x] **C3** Break an import during watch mode. Confirm the process stays alive, reports the error, and rebuilds when the module is restored.
- [x] **C4** Add a fixture with a cached dependency. Disconnect the network and build it. Remove the cache entry and verify the error identifies the missing input and how to supply it.
- [x] **C5** Add `pack <file>` through the same build path. Pack twice at different times, compare ZIP bytes, unpack, and compare file contents with B5.
- [x] **C6** Repeat A6 using the watcher. Record elapsed time including manual reload. Document the shortest verified steps for both linked scripts and unpacked exports. The watched standalone edit took 545 ms in the automated Chromium run, including the 200 ms observation delay. A separate headed Chromium run linked a local file through the native picker, edited it on disk, and verified the new toast after the dashboard detected the save.

## D · Reuse one UI component at a time

Start from the existing `src/modules/moss/ui/` implementations. For each preview, include a working import, one copyable usage example, its options and events, and the cleanup call where applicable.

- [x] **D1** Inventory existing exports and dashboard equivalents. For each button, toast, panel, modal and form, link the implementation and identify one real caller or mark it unused.
- [x] **D2** Create a local preview page for the shared button. Activate it with mouse, Enter and Space. Each activation increments a visible counter exactly once.
- [x] **D3** Add the toast preview. Trigger it twice, let both expire, and verify there are no stale toast nodes. Compare the bundle list with B6 for unnecessary modules.
- [x] **D4** Add the panel preview. Mount, remove and remount it three times. Verify one panel and one response per click.
- [x] **D5** Add the modal preview. Open by keyboard, tab through controls, press Escape and verify focus returns to the opener.
- [x] **D6** Add a form preview with one required field. Submit empty, correct it, and submit again. Verify one accessible error followed by one successful submission.
- [x] **D7** Introduce shared spacing, color, typography and focus tokens in the existing UI core. Apply them to the button first. Verify readable labels and visible focus in both light and dark modes.
- [x] **D8** Add hostile page CSS to the fixture. Verify the injected panel remains usable and mounting it leaves the host page’s own button styled as before.
- [x] **D9** Apply the verified tokens to the remaining previews one component per change. Check reduced motion for animated controls and a 320px-wide popup layout for clipping.

## E · Build a selection collector in working increments

Use local storage, a selection context menu, a popup and an options page. Start with a small native MV3 example so the project format reflects actual files.

- [x] **E1** Create a minimal manifest and worker that registers **Save selection**. Load unpacked. Verify the item appears once on selected text and stays absent on an empty selection.
- [x] **E2** Persist selected text with a stable ID. Save two selections quickly. Inspect storage and confirm both exist exactly once.
- [x] **E3** Add a popup with an empty state and saved entries. Save text containing HTML characters. Reopen the popup and verify literal text is displayed.
- [x] **E4** Add a shared delete button per entry. Delete one of two identical selections. Reopen and verify only the chosen ID disappeared.
- [x] **E5** Add an options page using the shared form for a maximum entry count. Set it to two and save three new selections. Confirm the newest two remain after reopening.
- [x] **E6** Stop the worker and save another selection. Verify the first event after restart is processed once. Reload the extension and confirm saved entries and preferences survive.
- [x] **E7** Describe E1–E5 in a versioned `moss.json` with explicit role, source and output paths. Parse it with `check`. Reject unknown versions and duplicate destinations with field-specific errors.
- [x] **E8** Generate the worker and popup manifest entries from the descriptor. Compare them with the hand-built example. Reject a conflicting manual worker path and identify both definitions.
- [x] **E9** Include options, styles and local assets in the build. Remove a referenced asset and confirm `check` reports its path. Restore it and verify the popup and options load without missing resources.
- [x] **E10** Add `init selection-collector <dir>`. Build, pack and unpack the generated project. Repeat E1–E6 on the unpacked ZIP and rerun B6 for single-file compatibility.

Chromium 151 ran the project build. Two real context-menu selections produced
distinct IDs, the popup displayed the original text, deleting one left the
other, and saving a third selection after changing the limit to two retained
the newest two. After stopping the worker from Chromium's service-worker
internals, the next context-menu save succeeded and honored the stored limit.

## F · Expand by recipe, in any order

All ten recipes now have local examples and recorded Chromium checks in the [browser recipe matrix](docs/browser-recipes.md). Pick the next recipe from a real extension request. For each row, first build the smallest working example, then add a separate smoke check and record browser version, setup, required permissions and support in Moss versus standalone export. Mark untested combinations explicitly.

| Recipe | Smallest change | Browser check |
| --- | --- | --- |
| F1 · Page content | Highlight a word on the fixture only | Navigate to a second path and verify no highlight |
| F2 · Keyboard shortcut | Save a selection through E2’s existing handler | One shortcut creates one entry, empty selection creates none |
| F3 · Alarm | Update a stored timestamp on a scheduled event | Stop the worker and observe the next update |
| F4 · Side panel | Reuse the collector list in a side panel | Save an entry and see it after reopening the panel |
| F5 · New tab | Render a local scratchpad | Write a note and reopen a new tab to recover it |
| F6 · Downloads | Export saved entries as JSON on click | Open the downloaded file and compare IDs with storage |
| F7 · Request rules | Block one local fixture image | Verify the adjacent image still loads |
| F8 · Offscreen document | Parse a fixed HTML snippet on demand | Run twice, verify the title and document cleanup |
| F9 · External messaging | Accept a ping from a designated companion | Verify the companion receives a reply and an unrelated sender cannot invoke it |
| F10 · Native messaging | Provide a separate local echo host and setup instructions | Verify a round trip and a readable missing-host error |

## G · Make every build reviewable

- [x] **G1** Add `check --json` with code, path, line when known, message and suggested fix. Parse stdout in a test for B3 and B4. Verify exit status agrees with the human-readable command.
- [x] **G2** Add a negative fixture each for conflicting settings and an unsupported export. Verify each diagnostic names the conflicting input and a supported correction.
- [x] **G3** Emit a sorted build report listing files, modules, permissions and host patterns. Trace each permission to a header, module or explicit project field. Compare toast and collector reports.
- [x] **G4** Diff two reports. Add one host pattern, verify one added host, remove it and verify one removal. Two identical builds produce an empty diff.
- [x] **G5** Add an optional feature that requests browser access on user action. Deny the request and confirm the original feature still works. Grant on retry and verify the optional action.
- [x] **G6** Add a standalone packaging check for remote script references and unresolved executable inputs. Verify one remote script fixture fails and a local script fetching JSON still builds.

## H · Work with a human or an AI assistant

- [x] **H1** Fill in the [task template](docs/extension-task-template.md) for F2. Include a selected-text example, an empty selection, expected storage changes and a permission review.
- [x] **H2** After B9, add a short `AGENTS.md` with the verified setup, style rules, example paths and commands. Follow those instructions in a clean directory and reproduce B9.
- [x] **H3** Generate a local capability index from the feature table and recipe records. Look up toast and selection storage. Verify each result links to an existing example or identifies missing coverage.
- [x] **H4** Check published starter snippets using the CLI. Break one import in a temporary copy and verify the check identifies the affected example.
- [x] **H5** Give H1 to a contributor or assistant with files and terminal access. Review the resulting diff with G4. Record Node results separately from the manual F2 browser check.
- [x] **H6** Add an optional browser CI job for B6 and E6. Run the ordinary offline suite with automation absent, then run the browser job and confirm both flows execute.

## I · Build like Lego, with AI

- [x] **I1** Logic blocks compile to readable code. Handwritten code always wins over older blocks.
- [x] **I2** Drag blocks and visible parts, with button equivalents for keyboard and touch.
- [x] **I3** Read the current page and fetch from listed sites, packaged only when used.
- [x] **I4** Build with AI through an API, the terminal bridge or a signed-in chat, always reviewed first. Verified with Claude Code and Codex. The Gemini CLI on the test machine was refused by Google's service. API keys were tested against a local stand-in, not the paid services.
- [x] **I12** One kind of thing, an extension, with one New button, one editor and the same three steps. Settings and Guide use grouped categories. Check with `npm run test:home`.
- [x] **I13** Use works for every kind that Chrome lets Moss run. `npm run test:types` makes, uses and exports ten kinds. Set `MOSS_VIDEO` to record them.
- [x] **I14** Build with AI for extensions that change a website, and for changing any extension written in code. Check with `npm run test:ai-code`.
- [x] **I15** Ready-made website extensions for the main Chrome Web Store categories, checked on real websites with `npm run test:sites`.
- [ ] **I5** An **Ask AI** block for exported extensions, where each recipient supplies their own key.
- [ ] **I6** Import and share block packs. Blocks from others must be data, never code that runs unreviewed.
- [ ] **I7** Branches and repeats: blocks that hold other blocks.
- [ ] **I8** More than one input field, with each value usable in a block.
- [x] **I12** App Library in Home and the popup, an icon for every extension, Discover, moss on website icons, and a Simple view in Studio. Checked by `npm run test:library`.
- [ ] **I13** Include the icon in **Download project for developers**. `moss.json` has no field for it yet.
- [ ] **I9** Chrome Web Store checklist: privacy answers and a permission explanation from the access list.
- [ ] **I10** Firefox export.
- [ ] **I11** Watch three first-time users build something without help. Fix the first place each one stops.

**To last ten years:** keep `studio.json` additive and readable by old versions, keep blocks and AI connections as table rows, take model names from each service's own list, and keep every exported extension working without Moss.

## Iteration record

Copy this line into the change description for each completed item.

`ID | change | command or browser action | expected | observed | time if measured | remaining checks`
