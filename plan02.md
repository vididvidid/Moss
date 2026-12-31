# Moss 02 — Build the extension you wish existed

**Design proposal · 31 December 2026 · Chromium first · 2027–2037**

A reader wants to save a paragraph without leaving the article. They choose **Save selected text**, try it on a sample article, and see the paragraph appear beside it. They can keep that behavior or change one function. Moss already knows how to create the menu, panel, storage and package. The first screen should prove it.

The decade-long promise is ownership. A person who builds a small tool today should be able to understand it, change it, move it and recover it ten years from now. A person who installs it should know when it runs, what it touches and how to stop it.

This is a design and delivery plan. Checkboxes describe future work. Keep the working [Studio](docs/studio.md), [previous milestones](docs/studio-plan.md), [CLI](ROADMAP.md) and existing projects usable throughout.

## 1. What people are struggling with

This is a targeted review of public reports, product documentation, extension collections and Moss source. Reports establish that a problem occurs. They cannot tell us how often, establish causality or represent every extension. No interviews or market-share estimates are implied. Priorities reflect potential harm, frequency within a workflow and cost of recovery.

| Evidence | Customer cost | Design decision and proof |
|---|---|---|
| [Tampermonkey user tried reinstalling after scripts stopped](https://github.com/Tampermonkey/tampermonkey/issues/2844) | A silent failure looks like a broken product | Diagnose manager state, script toggle, Chrome access and page eligibility separately. A fresh user can fix the blocked case without reinstalling. |
| [Developer expected popup persistence](https://www.reddit.com/r/chrome_extensions/comments/1poeuve), [Chrome popup behavior](https://developer.chrome.com/docs/extensions/develop/ui/add-popup), [side panel behavior](https://developer.chrome.com/docs/extensions/reference/api/sidePanel) | Clicking into the article interrupts work | Show the click-away behavior before choosing. Move a draft to a panel without retyping. |
| [Addy.io permission change caused alarm](https://www.reddit.com/r/addy_io/comments/1r3w1oz), [Chrome permission options](https://developer.chrome.com/docs/extensions/develop/concepts/declare-permissions) | A helpful feature can look like a takeover | Explain each new grant beside the choice that adds it. Test refusal and removal. |
| [OneTab users reported missing saved tabs](https://www.reddit.com/r/OneTab/comments/1ra7f41/lost_all_tabs_in_an_update/) | Local history may embody years of work | Preview migrations, retain a recovery copy, test restoring on another profile. Distinguish project backup from runtime data. |
| [WXT developers debated automatic reload](https://github.com/wxt-dev/wxt/issues/975) | Refreshing can discard a form. Skipping refresh can leave stale code | Show affected tabs and offer reload of this tab. Test with an unsent form on another tab. |
| [A shortcut broke text selection](https://www.reddit.com/r/chrome/comments/10ngmno) | The user cannot identify which extension took a key | Make shortcuts optional. Show assigned state in the installed extension and offer a menu fallback. |
| [Dark Reader documents lag and rendering failures](https://github.com/darkreader/darkreader.org/blob/main/src/help/topics/en.md) | A page enhancement can make a site unusable | Offer per-site pause, remove injected UI on teardown, profile long and changing pages. |
| [Developer reported store rejection](https://www.reddit.com/r/chrome_extensions/comments/1q7djyu), [Chrome guidance on remotely hosted code](https://developer.chrome.com/docs/extensions/develop/migrate/remote-hosted-code) | A working demo can still fail distribution | Check packaged files and explain findings with paths. Keep publication review separate from local install. |
| [Chrome worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle/) | Background work can lose in-memory progress | Persist resumable state. Test worker termination before and after a write. Ask before repeating an irreversible step. |

**Research upkeep.** Quarterly, sample recent positive and negative reviews across the job families below, support threads, issue trackers and developer forums. Record product, platform, date, link, task, symptom, workaround, severity and counterexamples. Remove duplicates, omit personal details, publish sample sizes and gaps. Interview people who abandoned setup as well as successful creators. Reprioritize when observed failures contradict this plan.

## 2. Which extensions should the pieces support?

[Google’s 2023 selection](https://blog.google/products-and-platforms/products/chrome/favorite-google-chrome-extensions-2023/) spans translation, accessibility, shopping and workflow capture. [The 2025 selection](https://blog.google/products-and-platforms/products/chrome/our-favorite-chrome-extensions-of-2025/) adds document assistants and creative editing. These are curated examples. Combine them with [DailyScripts](https://github.com/vididvidid/DailyScripts), local [browser recipes](docs/browser-recipes.md) and the reports above. Build reusable behavior across families before adding niche integrations.

| Job and examples | Default experience | Reusable pieces | Delivery |
|---|---|---|---|
| Count, clean or convert text | Popup | Input, transform, result, copy | First release |
| Collect quotes, YouTube notes | Selection menu → side panel | Selection, source link opt-in, local list, search, undo | First release |
| Adjust one site, rotate a photo, print a problem | On-page control | Site picker, target, reversible change, reset | Next |
| Read comfortably, Dark Reader style | Toolbar click + site settings | Per-site toggle, contrast, exclusions, teardown | Next |
| Resume research, OneTab style | Panel + full library | Tab selection, groups, restore preview, deduplication | Next |
| Set a focus routine | New tab + settings | Clock, checklist, local preferences, restore instructions | Next |
| Repeat steps, FollowMe or Scribe style | Panel + page highlights | Recorder, ordered steps, wait, stop, failure recovery | Next |
| Clean browsing data, Fire Button style | Explicit toolbar action | Scope, time range, consequence, confirmation, receipt | Advanced |
| Track a price or change | Schedule + activity list | Exact site, interval, comparison, retry, optional alert | Advanced |
| Translate, summarize, draft | Selection + panel | Local transform or reviewed provider, outgoing text preview, cancel | Advanced |
| Inspect a page or test layouts | Panel + optional device tools | Target inspector, viewport, diagnostics, detach | Advanced |
| Edit an image or PDF | Dedicated workspace | File picker, progress, cancel, save a copy | Explore |
| Fill forms or manage credentials | Field-adjacent assistance | Explicit invocation, dismiss, sensitive-field exclusion | Research only. Vaults need separate specialist review. |

Delivery marks redesign priorities. Existing capabilities remain available. A family earns a starter when two different projects can use its parts and someone can complete the task without learning the underlying browser API.

## 3. Cut the decisions that come too early

| Current source observation | Proposed change | Preserve |
|---|---|---|
| [Dashboard](src/dashboard/index.html) presents Script, Extension, Module and Import together | Give first-time users **Create extension**, **Open project** and **Import script**. Returning users land on recent work. | Direct script and module creation in a visible Create menu, editor shortcuts and deep links |
| [Studio](src/studio/index.html) opens a working counter alongside starter, placements, field configuration and appearance | Keep the working sample. Lead with a task and its result. Show properties only for the selected part. | Blank project, all nine placements and multi-action bindings |
| [Collector starter](src/lib/studio-templates.js) combines five placements and binds clear to options | Start new collectors with menu and panel. Put **Clear saved items…** in the collection with count and confirmation. | Existing bindings on import, with a review warning for destructive actions |
| Studio puts logic below components and access at the bottom | Keep **Edit action** beside the selected result and an access summary beside **Build** | Full source, exact grants and isolated sample runner |
| Source, developer project, extension and .moss downloads occupy two areas | One **Build** sheet organized by destination. Project backup stays in File. | Every existing file type |
| [Popup](src/popup/popup.html) combines global state, page scripts and access warnings | Lead with current site and available actions. Label global control **All Moss scripts**. | Global emergency stop and individual choices |
| [Studio CSS](src/studio/studio.css) defines a separate palette and large title while [manager tokens](src/ui-tokens.css) already exist | Share typography, focus, spacing and semantic colors. Keep project styling independent. | Light, dark, system and editor size preferences |

## 4. The first five minutes

**Entry.** In the unpacked setup guide show the exact folder containing manifest.json, how to load it, where to find Moss in Extensions and how to reopen it. On first open offer a working offline example immediately. Ask for Allow User Scripts when a task needs it. Keep standalone creation accessible when this switch is off. Link to Chrome details, recheck on return, then resume the same draft.

**First useful result.** Choose **Save selected text**. A short sample article already has a highlighted sentence. Press **Save selection**. A side panel shows one saved item with Undo. Label the entire scene **Sample page · nothing saved to your browser collection**. Resetting the sample clears only sample data. Let people select their own text next. No account, tour, model, token or command line.

**Change one thing.** Select the saved item, choose **Edit action**, and see sample input, the existing function and expected output. Change the transformation to trim whitespace. Run the sample again. Show actual output beside expected output, with whitespace visible on demand. Preserve the previous working version on error.

**Use it.** Choose **Build → Chrome extension**. Show the menu and panel, access reasons and data location. Download ZIP, extract, load the folder, select text on an ordinary page and right-click. Provide a checklist the user can verify. The Studio preview cannot certify that another extension was installed. Offer **Edit again** and instructions for reloading the same unpacked folder after a rebuild.

**Return.** Reopen the project at its last selected part with a visible save timestamp. Show the last successful build and changes since then. A creator can duplicate the project before experimenting.

## 5. Layout and navigation

Proposed desktop state after choosing the collector. The center is the thing being made. The selection controls what the right column shows.

~~~
Moss  /  Reading notes      Saved locally 10:42      Undo  Redo    Build

Structure            Sample page      [Try it | Edit]     Selected item
                     ┌───────────────────────────────┐
Right-click menu     │ Article          Reading notes│    Title
  Save selection     │                  1 item       │    [Reading notes   ]
Side panel           │ A highlighted    A highlighted│
  Search             │ sentence.        sentence.    │    When saved
  Saved items        │                  Undo         │    [Save selection ▾]
                     └───────────────────────────────┘    Edit action
+ Add part           Reset sample                         Access details
~~~

- At 1120 CSS px and above use a 216 px structure column, flexible center and 288 px inspector. Keep the project bar visible. Give the preview the remaining height. Avoid nested scrolling within one form.
- At 760–1119 px use a collapsible outline and one inspector drawer. Below 760 px switch among **Preview**, **Parts** and **Action** with persistent selection. Close drawers with Escape and return focus to the opener.
- **Try it** activates controls. **Edit** selects them. A visible mode label prevents accidental execution. The outline gives every selectable item a keyboard route. Reorder with Move up/down as well as drag.
- **Edit action** replaces the center with a wide code editor and a collapsible sample/result pane. Back restores the exact preview state. Keep an explicit **Run sample** button. Never execute a side effect on each keystroke.
- The toolbar popup starts with the site name, one likely action, then running scripts and a link to **Open Moss**. For blocked pages show why and a safe example to try. Keep global pause visible with a clear scope. For long lists provide search.
- Settings groups are **Running scripts**, **Appearance**, **Editor**, **Updates**, **Backups** and **Connections**. Search by old terms as well. Show current value, default, effect and reset per group. Keep secrets out of exports and logs.

## 6. Choose by behavior

| Question shown to creator | Choice | Demonstration or constraint |
|---|---|---|
| Need a quick form? | Toolbar popup | Click outside to see it close. Offer a panel for longer work. |
| Need it beside the page? | Side panel | Switch pages in the sample. Label whether state belongs to the tab or project. |
| Working with selected text? | Right-click menu | Highlight a sentence first. Show the empty-selection case. |
| Should it live inside a site? | On the page | Show matching and excluded URLs, a dismiss control and scope. |
| Need preferences? | Settings page | Change a setting and see another view update. |
| Replace the start page? | New tab | Explain the override and restoration before build. |
| Prefer keys? | Keyboard shortcut | Show suggested versus assigned keys and reassignment instructions. |
| One immediate command? | Toolbar click | Explain the shared icon conflict and offer to move a popup action into the panel. |
| Run periodically? | Scheduled task | Show the current 15-minute sample behavior, last result and limitations. Simulate a tick. |

Default to one recommended combination. **Add another place** reveals the others. Switching placement preserves actions, content and settings. Preview a migration before removing anything incompatible. Cancel restores the prior state.

## 7. Visual and language specification

Use restraint, direct manipulation and legible hierarchy. Keep Moss recognizable through one green accent, quiet neutral surfaces and real previews. No ornamental dashboard metrics, full-screen welcome carousel or dependency on a proprietary font.

| Role | Proposed size / line height / weight |
|---|---|
| Project title | 24 / 30 / 600 |
| Section | 18 / 24 / 600 |
| Body and editable fields | 16 / 24 / 400 |
| Buttons and navigation | 14 / 20 / 600 |
| Secondary metadata | 13 / 18 / 400 |
| Code | 14 / 22 / 400, adjustable |

Use rem equivalents, system-ui with local platform fallbacks, ui-monospace for code and tabular numerals for counts. Preserve normal tracking and natural wrapping. Use a 4, 8, 12, 16, 24, 32 spacing scale, 8 px control radii, 12 px panels, 40 px default controls and 44 px touch targets. Let compact density reduce whitespace while preserving hit areas.

Start with light canvas #F5F7F4, text #18251C, action #215A40 with white text. Dark canvas #171B18, text #ECF3ED, action #A9DABB with dark text. Measure every state before adoption. Target 4.5:1 text and 3:1 meaningful UI boundaries, visible focus, forced colors, reduced motion, 200% zoom and 320 CSS px reflow. Use words and icons together for warnings. Test long German labels, Arabic direction and CJK fallback. Keep site CSS outside generated controls and project themes outside Studio.

| Current term or failure | Proposed wording | Next action |
|---|---|---|
| Starter | What do you want to make? | Try an example |
| Layout direction | Arrange items | Stacked / Side by side |
| Appearance | Spacing | Default / Compact / Spacious |
| Site match | Which pages? | Choose a site / Edit pattern |
| Browser capabilities | What can it do? | Add a feature |
| Action body | What happens when you save? | Run sample |
| Copy action task | Copy coding instructions | Review included text |
| Download source | Save editable project | Show studio.json in supporting text |
| Access denied | Downloads are off. Your items are still here. | Allow downloads / Keep working |
| Save failed | This change hasn’t been saved. | Retry / Download a copy |
| No result | Select text on the page, then try again. | Try sample text |
| Stale script | This tab is still using the previous version. | Reload this tab / Later |

Use the actual verb in dynamic prompts. Reserve ellipses for actions requiring another decision. Show technical detail on request. Never claim a save, deletion, installation or successful run without evidence.

## 8. How the pieces fit together

A project describes **when → input → action → result → where it lives**. For example, right-click → selected text → trim → append to list → this device. Generate wiring, registration, settings, error states and access explanations from that description. Keep a plain function as the smallest editable unit.

- Extend [templates](src/lib/studio-templates.js), [components](src/lib/studio-components.js), [actions](src/lib/studio-actions.js) and [capabilities](src/lib/studio-capabilities.js) through the [existing compiler](src/lib/studio.js). Share the same definitions between preview, checks, CLI and export.
- Give each part a stable ID, version, display name, input and output types, default example, supported places, access needs, empty/loading/success/error states, keyboard behavior and migration test. Hide irrelevant properties. Explain incompatible choices in place.
- Begin with text, choice, switch, button, status, list, confirmation and progress. Compose search + list + empty state into a reusable collection. Saved groups retain independent IDs and show missing action references before insertion.
- Offer built-in actions for trim, count, save, show and copy. Keep custom JavaScript available at every step. Support multiple actions only when requested. Highlight the exact control that calls each action.
- Keep AI optional. A reviewed copyable task includes the selected function contract, synthetic sample and expected result. Show a diff and require a sample run before accepting suggested code. Never silently send page text, tokens or project files. Keep manual editing fully offline.
- Treat a generated file edit as a possible fork. Compare before overwriting and allow a new output directory. Preserve developer files and explain which changes can reopen visually. Avoid promising arbitrary JavaScript round trips.

### Build destinations

| Choice | Artifact | Required explanation |
|---|---|---|
| Run in Moss | .moss | Only compatible page projects. Explain incompatible placements and offer a separate compatible copy. |
| Chrome extension | ZIP | Extract and load the folder containing manifest.json. Include a real trigger checklist. |
| Continue in an editor | Developer ZIP | Identify moss.json, editable source, generated files and local build command. |
| File → Save editable project | studio.json | Reopen in Studio. Explain exclusions such as live collection contents and secrets. |

Show access as **feature → reason → scope → when → remove**. Compare with the last build. Separate manager grants from exported grants. Show the raw manifest with the reason for each entry. Keep device emulation, native connections and external messaging opt-in. Simulate sensitive actions with synthetic data. Show any unknown custom-code data flow as unknown.

## 9. Implementation sequence

Each row is one reviewable commit. Run the listed check plus repository tests for code changes. Record Node and Chromium results separately. Keep each new route reversible until parity is proven. Ship the first complete workflow before widening the catalog.

### A. Measure and protect the current product

- [ ] A01 Capture fresh, returning, blocked and offline screens at desktop and narrow widths. Record current decisions, time, errors and keyboard path for the counter and collector.
- [ ] A02 Run the [existing first-use protocol](docs/studio-plan.md) with three independent newcomers. Record misses and assistance separately from automation.
- [ ] A03 Freeze representative studio.json, .moss and developer ZIP fixtures. Reopen and compare output behavior and permissions.
- [ ] A04 Add a reversible design switch. Verify switching back retains unsaved work or offers a recovery copy.

### B. Give the first session one purpose

- [ ] B01 Share typography and color tokens across manager and Studio. Compare both themes and editor settings.
- [ ] B02 Add the first-use and recent-work dashboard states. Reach existing script and module workflows by keyboard.
- [ ] B03 Separate manager-off, unavailable user scripts, disabled script and excluded page messages. Verify each recovery route.
- [ ] B04 Add the task chooser with counter, cleaner and collector. Keep a blank start and all existing starters searchable.
- [ ] B05 Create the sample article with keyboard-selectable text. Verify reset leaves real data untouched.
- [ ] B06 Add the two-place collector default for new projects. Load an older five-place project without changing it.
- [ ] B07 Show saved item, Undo and empty state. Verify repeated save and undo produce the expected count.

### C. Build around the live result

- [ ] C01 Implement the responsive preview shell. Test 1440, 1024, 760 and 320 px widths with long project names.
- [ ] C02 Connect outline, selected part and inspector by ID. Verify Try and Edit never invoke each other.
- [ ] C03 Move labels, spacing and theme to scoped properties. Verify changing project theme leaves Moss unchanged.
- [ ] C04 Add placement demonstrations for popup, panel and menu. Test click-away, panel continuity and empty selection.
- [ ] C05 Add page, preferences and new-tab demonstrations. Verify page exclusions and override explanation.
- [ ] C06 Add shortcut, toolbar and schedule simulations. Explain conflicts and distinguish suggested shortcuts from installed assignments.
- [ ] C07 Add placement change preview. Cancel and undo must restore bindings, access and input.
- [ ] C08 Add keyboard insertion, moving, duplication and deletion. Preserve focus and announce new position.
- [ ] C09 Make saved groups portable. Test missing actions, duplicate IDs and a second insertion in another project.

### D. Make one function enough

- [ ] D01 Open the action from its control. Display sample input, code and output together. Return without losing selection.
- [ ] D02 Add built-in transforms with editable examples. Verify the same input produces the same result in preview and export.
- [ ] D03 Show expected versus actual, syntax location, timeout and retry. Keep the last working output available.
- [ ] D04 Show which controls use an action. Prevent dangling bindings on rename or removal.
- [ ] D05 Add reviewed coding instructions and a local paste-and-compare flow. Test entirely offline with synthetic data.
- [ ] D06 Show saving, saved, failed and conflicting draft states. Simulate quota failure and two editing tabs.

### E. Deliver and recover

- [ ] E01 Show access reasons at selection time. Compare removing a feature with the actual manifest diff.
- [ ] E02 Add the destination sheet. Verify all four files reopen or install as advertised.
- [ ] E03 Add the unpacked install checklist and update path. Test on a clean profile and after a second build.
- [ ] E04 Move destructive collection actions behind a scoped confirmation. Cancel, verify counts and test keyboard focus.
- [ ] E05 Redesign the manager popup around current site and running status. Verify global stop remains discoverable.
- [ ] E06 Add affected-tab preview and reload choice. Preserve explicit existing preferences. Check a second tab with unsaved text.
- [ ] E07 Add versioned project recovery snapshots, bounded retention and export before migration. Restore in a different profile.
- [ ] E08 Add separate collection backup and restore preview with duplicate handling. Verify cancellation makes zero writes.
- [ ] E09 Add local diagnostics with redacted default output. Test denied access, unavailable trigger, worker restart and stale tab.
- [ ] E10 Add package checks for missing assets, unintended hosts and potential remote code. Report uncertainty and never guarantee store approval.

### F. Expand only after the first workflow passes

- [ ] F01 Build a reversible site-adjustment starter. Test navigation, hostile CSS, pause and complete cleanup.
- [ ] F02 Reuse its site controls for a reading aid. Measure idle work and interaction delay on a large changing fixture.
- [ ] F03 Build a tab-session starter. Restore a subset and skip duplicates without closing originals.
- [ ] F04 Build a focus new-tab starter. Verify preference persistence and explain how to restore the previous start page.
- [ ] F05 Bring the existing recorder into the new shell. Exercise Stop, failed target, viewport mismatch and companion closure.
- [ ] F06 Add a scoped cleanup starter with a dry run. Test only on disposable profiles containing synthetic data.
- [ ] F07 Add a change monitor using a local fixture. Stop the worker between checks and verify no duplicate alert.
- [ ] F08 Add a translation-style provider interface with a local fake. Verify cancellation and zero outgoing traffic by default.
- [ ] F09 Audit the full catalog with keyboard, screen reader, zoom, forced colors, RTL and offline checks. Log real failures.
- [ ] F10 Repeat the newcomer study and publish the comparison. Retire the old route only after migration and recovery pass.

## 10. How to decide whether to ship

Proposed targets, subject to a measured baseline. Collect results locally with consent. Record abandonment and assistance. A scripted speed measurement cannot stand in for human comprehension.

| Test | Release decision |
|---|---|
| First successful sample | At most three purposeful activations from Dashboard. Each of the first three newcomers completes within 60 seconds unaided. Report individual times. |
| First installed result | Each participant saves a real selection on a fixture page within five minutes from Studio. Time initial manager setup separately. |
| Understanding | Before build, each person can identify the trigger, data location and permission scope. Fix any dangerous misunderstanding. |
| One change | A beginner can change a label without opening code. A developer can change a transform in one function without editing a manifest. |
| Continuity | Zero silent data loss across reload, cancellation, failed save, denied access, migration and interrupted build fixtures. |
| Performance | Set a baseline on a named low-end machine. Target under 100 ms for routine local UI feedback at p95 across 100 interactions. Report build time separately. |
| Fidelity | Exercise all nine placements in Chromium. Compare actual triggers, labels, results and grants against the preview contract. Label simulated behavior. |
| Regression | Run npm test, npm run check, npm run test:browser and relevant userscript fixtures. Include real FollowMe and a plain userscript. Use disposable profiles for destructive tests. |

Three participants form an early usability gate. Follow with a broader mix of keyboard users, non-programmers, script authors, returning maintainers and people who previously abandoned setup. Give them goals without naming controls. Ask where they hesitated, what they expected and how they would recover.

## 11. Ten-year stewardship

| Horizon | Product decision | Evidence required before expanding |
|---|---|---|
| First 90 days | Deliver A–E in small releases, beginning with the collector. Re-estimate after A. | A person can build, install, change and recover one useful tool. |
| Year 1 | Expand F by observed demand. Keep the catalog searchable and retire redundant starters. | Two unrelated uses per shared part and measured task success. |
| Years 2–3 | Publish versioned project and part specifications, migration fixtures and an offline reference library. | A clean machine can rebuild an older project from documented files. |
| Years 4–6 | Evaluate additional browsers and reviewed third-party parts. Separate browser adapters from portable actions. | Capability parity matrix, graceful unsupported states, provenance, rollback and maintenance ownership. |
| Years 7–10+ | Maintain a compatibility archive and a documented exit path. Revisit assumptions about AI and browser distribution annually. | Restore the oldest supported project, export readable code and run core actions without a hosted Moss service. |

Every year rebuild a frozen project, remove a dependency in a test environment, rehearse recovery and review the most frequent abandoned task. If a feature adds another permanent choice to the first screen, demonstrate which existing decision it removes or why it prevents harm.
