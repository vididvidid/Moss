# Moss 02 — Keep the parts of the web you came for

**Product strategy and delivery plan · 2027–2037 and beyond · Revised 31 December 2026**

**First customer to test — someone who uses the same sites to study or read several days a week, gets distracted by one recurring section and has no desire to write code.** They can point to the problem. They want the useful part of the site to keep working tomorrow.

A student opens a lecture. They want search, captions and the player. The recommendations pull them away. They open Moss, choose **Hide a section**, point at the recommendations and see the page without them. **Remember on this site** makes the choice stick. Next week they want it back. **Show again** is in the same place. That entire experience is the first product demo.

**The long-term goal is to make a personal browser tool as easy to change as a spreadsheet formula.** A reader can make a change directly. A hobbyist can combine a few actions. A developer can write one function and produce a standalone extension. A company can inspect, approve and maintain the result. Each path shares the same underlying behavior. People can stop at any level and still own something useful.

[Launcher design](#the-new-launcher) · [Customer and first experiment](#who-is-this-for) · [Evidence and decisions](#1-what-keeps-going-wrong) · [Studio experience](#4-the-first-five-minutes-in-studio) · [Engine](#8-one-engine-for-studio-the-cli-and-other-tools) · [Delivery sequence](#9-implementation-sequence) · [Ship criteria](#10-how-to-decide-whether-to-ship) · [Ten-year plan](#11-ten-year-stewardship)

## Who is this for?

The strongest starting hypothesis is a pattern of behavior. **I need this website, except for this part.** It comes through in requests from [people studying across sites](https://www.reddit.com/r/chrome_extensions/comments/1wezp1t/is_there_an_extension_that_lets_you_hide_random/), [returning readers](https://www.reddit.com/r/chrome_extensions/comments/1f3iu3j/) and [people whose change vanished on refresh](https://www.reddit.com/r/uBlockOrigin/comments/1ngbsim/). The reports justify a test. They do not establish the authors’ technical skill, market size or willingness to switch.

| Who to recruit | What they want to avoid or improve | Current workaround to observe | Product decision |
| --- | --- | --- | --- |
| **First** · students, self-directed learners and frequent readers on desktop Chromium | Keep the lesson or article, lose the repeated distraction | Close the same panel, scroll past a feed, switch readers, use site settings, install a blocker | Test one reversible change on a page they revisit. Success happens on the next visit. |
| **Second** · people taking notes across sites | Get clean text into notes without retyping or losing a quote | [Remove line breaks manually](https://www.reddit.com/r/techadvice/comments/1yvrus5/copying_from_pdfs_creates_weird_line_breaks/), paste into another app | Compare **Join broken lines** with their current method. Preserve paragraph breaks, show before and after, copy only on command. |
| **Third** · support, administration and operations staff | Skip repetitive formatting and navigation | Re-enter an identifier, [refresh a work list](https://www.reddit.com/r/firefox/comments/18h7ag9/), maintain a personal spreadsheet | Start with a local transformation. Interview the operator and the IT approver separately before adding automation. |
| Hobbyists and power users | Reuse a change or help a friend | Install several narrow utilities, edit someone else’s script | Offer **Customize** and a readable recipe after the first win. Let the recipient inspect and try it before saving. |
| Developers and maintainers | Ship a robust tool without repeatedly wiring browser APIs | Recreate messaging, state, setup and release steps | Studio, CLI and eventually a reusable engine. Make an ordinary extension that works independently of Moss. |
| IT, security, QA and support | Approve and recover a known release | Inspect manifests, request screenshots, reconstruct incidents | Produce review evidence from the same build. Keep administration out of the first-use experience. |

**Outside the initial audience.** Native mobile app users are outside desktop Chromium. Someone satisfied by [a site's jump link](https://www.reddit.com/r/complaints/comments/1pzw6lc/) already has a good solution. An employer-controlled browser requires its approved route. Do not ask ordinary users to enable developer mode, paste code, load a ZIP or disable company controls to reach the intended consumer experience.

### Where to find the first customers

| Place to listen or recruit with permission | Language to test | Signal that matters |
| --- | --- | --- |
| Study groups, university learning centers and communities like [GetStudying](https://www.reddit.com/r/GetStudying/comments/1k2r376/) | **Watch the lesson. Hide the recommendations.** | Someone can show a recent session where the feed interrupted their work. |
| Reader communities, browser help forums and [customization requests](https://www.reddit.com/r/chrome_extensions/comments/1f3iu3j/) | **Hide this section every time I visit.** | They return to the same site, already work around the problem and still want a change after trying an existing tool. |
| Writing centers and [student note-taking discussions](https://www.reddit.com/r/techadvice/comments/1yvrus5/copying_from_pdfs_creates_weird_line_breaks/) | **Fix broken lines before I paste.** | They demonstrate the manual cleanup step twice and can recognize when the proposed result changed meaning. |

Test the outcome wording against **Build a browser extension** with the same demonstration. Record which promise people understand, what they expect access to mean and whether they come back. Count a participant who solves the problem with a site setting as evidence against adding a feature. Forum reactions alone cannot establish a market. Treat the person who uses it, the person who installs it and a possible buyer as separate roles. No pricing assumption enters the first pilot.

### The new launcher

**Implementation update · 31 December 2026** — [See the installed launcher, dashboard and Studio](docs/design/README.md). Chrome tests now exercise all three views, pin replacement, search, pause and a site-specific rule. The launcher manages Moss scripts. The first two Create actions currently target marked comments and article paragraphs. Arbitrary section selection, the personal build and the customer study remain ahead.

![The implemented launcher with a 20-tool test library](docs/design/launcher.png)

**Open Moss and recognize what you need by its place, picture and name.** The user's three-frame sketch replaces the proposed scrolling manager popup. Keep the first-use personal task simple. Let the same design grow when someone has twenty tools.

[Open the clickable offline study](docs/launcher-sketch.html) in a browser. Try paging, choosing a favorite, searching for “quote”, then opening Create. The study uses 20 sample tools, in-memory controls and no network. Reset restores the example. It demonstrates navigation and pinning. It cannot run, pause or install real extensions.

[Earlier three-frame design study](docs/launcher-views.png)

**One window, three destinations.** Show only one at a time. The top strip always stays in the same position. Opening Moss starts on the current site. Close and reopen on the same tab to return to its last site page. A new site starts on page one. Never reopen an old search or a sensitive confirmation automatically.

| View | What appears | What stays out of the way |
| --- | --- | --- |
| **On this site** | Short host name, up to six labeled tiles, previous/next and page dots when needed, up to three favorites along the bottom | Other sites, unmatched tools, separate command lists, technical modes and background logs |
| **All extensions** | Two columns of named folders with up to four miniature icons each. Search stays at the bottom. Click a folder for its tools. | Installation order, URLs, settings and a second level of folders |
| **Create** | **Hide something**, **Improve this page**, **Save something**, **Automate a task** | Blank code editor, browser APIs, project formats and permission setup |

“All extensions” covers tools managed by Moss, including disabled ones. Installed standalone Chrome extensions, Studio drafts and modules stay outside this inventory. Adding a launcher must require no new browser permission. Use the personal build's own saved changes in its library and call it **All changes** if people confuse the scope. Keep **Pause all** scoped to Moss with an accessible name and a visible **Resume all** state. Warn before an action would reload pages.

#### The six plus three rule

- Default to three columns and two rows as drawn. Reserve a quieter bottom tray for **up to three user-chosen favorites**. A favorite appears once on this screen. It stays in its library folder. Never auto-fill empty slots, rotate by usage or change positions when a tool runs.
- **18 application icons is an absolute ceiling per frame, including favorites.** The default shows at most nine. The four folder previews show at most 16 miniature icons with no tray. Resist adding a density control until a real user needs one.
- Use stable tool IDs and saved order. New items go last. Preserve the existing order on migration. Pinning a fourth offers a choice of three to replace or Cancel. Removing a pin leaves the tool installed. Keep global favorites in their slots on other sites. Mark an incompatible one **Unavailable here** and allow inspecting it without executing it or widening access.
- Initial target is 368 × 536 CSS px, fitting down to 320 px wide. Use system type, 52 px icons and 44 px favorites with legible 13 px captions. Each icon and label form one generous mouse target. Permit two-line names, expose the full name to assistive technology and in details. At large text sizes show fewer rows before shrinking a target. Allow scrolling when needed for accessibility.
- Show a recognizable local icon or a consistent initial with a shape. Resolve duplicate names in details. Avoid network requests just to draw a tile. Use blue for actions and selection. Keep green for enabled switches and positive status. No bouncing badges or automatic carousels.
- Clickable arrows and position indicators are sufficient with a mouse. No swipe, drag, hover discovery, long press or right-click is required. Left and Right change pages outside text fields. Give each indicator a name such as **Page 2 of 3**. For many pages use a compact current/total control and arrows. Preserve focus and announce the new page. Hide paging when there is one page.

| Example on one site | Grid pages | Favorites | Expected response |
| --- | --- | --- | --- |
| No tools | None | None | One useful first action, **Hide a section** in the personal pilot or **Create for this site** in the manager |
| Two tools | 2 | None | Keep large targets. Omit empty placeholders and arrows. |
| Nine tools with three pinned | 6 | 3 | All visible, no pager |
| Twenty with three pinned | 6, 6, 5 | Same 3 on every page | Seventeen unique grid items. No duplicates with the tray. |
| Twenty with no pins | 6, 6, 6, 2 | None | Four pages. Library is always one click away. |
| One hundred | Six per page by default | Up to 3 | Search directly by name, action or category. Keep paging controls bounded. |

#### How the complexity stays hidden

1. **Find.** Prefer an existing user folder. For unfiled tools start with Focus, Reading, Saving and Utilities. Use explicit recipe categories and a predictable fallback for imports. Do not infer interests from browsing. Page extra folders four at a time. Search the entire local inventory as the user types, including disabled items, aliases and command captions. Show matches in the same grid. Slash focuses search. Escape clears it. Back restores the query, folder, page and focused item.
2. **Use.** One tile per tool. A clearly labeled, reversible action with a single known command can run directly and offer Undo. A multi-action tool opens its own small card with the most useful action first. An unfamiliar script opens details. Never toggle, run arbitrary code, grant access or erase data merely because a user tried to inspect an icon. Avoid turning the entire popup into a control panel.
3. **Adjust.** Each tool has a mouse-visible path to **Details** through its library tile, including tools that run directly from the site grid. Provide Pin, Enable or Disable and **More**. Put access, editor, status, commands and errors inside the relevant tool. Use **Open Moss** from the brand menu for the full manager. Leave the site grid intact on return.
4. **Create.** Show one working example after a choice. Hide → select a section. Improve → adjust text size. Save → try a quote. Automate → preview two sample clicks. Offer **Customize** after the result. In the one-task personal pilot expose only working actions. Keep full Studio and scripts available from the manager. Never ship placeholder actions as working tools.
5. **Recover.** A failed operation gets one line with a concrete next step. If work needs an open page, use a panel or full editor before someone types a long draft. Keep critical access changes, destructive consequences and unsaved work visible.

| User sees | What Moss knows | Next step |
| --- | --- | --- |
| **Nothing here yet** | No eligible tools on an ordinary site | Create for this site or open the library |
| **This page can’t be changed** | Chrome blocks access to this page | Try a sample page. Keep the library usable. |
| **Moss is paused** | Global stop is active | Resume all without changing individual enablement |
| **Off** or **Needs access** | Disabled or missing an identified grant | Explain the scope in the card. Require an explicit choice. |
| **Reload this tab** | Existing code is still active | Reload or Later. Respect saved reload preferences and explain affected tabs. |
| **Couldn’t run** | A registration or command failed | Retry after showing the cause. Keep raw details behind More. |
| **No matches** | The search returned nothing | Clear search without losing the library |
| **Choose again** | A saved page section no longer matches | Leave the page alone and offer to repair the rule |

**Connection to existing code.** Adapt [popup data and events](src/popup/popup.js) before changing [the markup](src/popup/popup.html). Preserve match/exclude evaluation, disabled-item preferences on the site view, background scope, live command routing by script ID, reload behavior, troubleshooting and dashboard deep links. A match shows eligibility. Only claim **Running** when the runtime confirms it. Recheck the active tab before executing a command. Changing tabs, removing a script or losing a connection must never send an action to a different page.

**Apply the same approach beyond the popup.** The dashboard opens with one recent project and Create. The editor gives the result the most room. Settings are searchable and scoped to the selected object. Build offers one recommended destination with others a click away. The full manager remains available to people who deliberately want lists, bulk editing or diagnostics. Every extra control needs a task and a clear place to return to.

### First use on a page

While selecting, replace the popup with an outline on the page, **Choose this section**, **Choose a larger area** and **Cancel**. Offer an equivalent keyboard list of named regions. Escape restores the original view. Do not activate an underlying link while selecting it.

| Moment | What Moss says or does | What could go wrong |
| --- | --- | --- |
| Try | **Hidden for now · Undo**. The change applies to this document only. | If a page is unsupported, explain why and offer the sample page. Never imply a reload will remember it. |
| Keep | **Remember on study.example**. Explain that Chrome will ask for site access to repeat the change. | Declining keeps this trial temporary. Never keep asking on every visit. |
| Return | Hide the same region only if one reliable match still exists. Keep the lesson, navigation and form fields usable. | With zero or multiple matches, leave everything visible. Show **The page changed · Choose again** in Moss. Never guess a replacement. |
| Recover | **Show again** removes that rule. **Pause changes here** suspends rules. **Forget this site** offers to remove all saved rules here. | Remove unused site access, and explain when an already-open tab must be reloaded. Avoid reloading unrelated tabs. |
| Go further | **Customize** opens the saved change in a restricted Studio view for rules. | Leave the working version untouched until the user previews and saves a replacement. |

**How it should work.** Prototype with packaged behavior and local data in a minimal Chromium build isolated from the full script manager. Use [temporary active-tab access](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab) on invocation with scripting. Limit temporary changes to the current document even where the browser grant lasts longer. For persistence, declare eligible HTTPS sites as optional, [request only the chosen host](https://developer.chrome.com/docs/extensions/reference/api/permissions) on a user gesture, then register the scoped [content script](https://developer.chrome.com/docs/extensions/reference/api/scripting). Show the difference between optional eligibility and grants in effect. Test denial, revocation, removal and restart. Require no installed all-sites grant, arbitrary code runner or userScripts permission on this path.

Store local rule ID, site, constrained structural match, enabled state and a user-editable name. Never save page text, account identifiers, URL queries or HTML snapshots as selectors. Start with unambiguous nonessential sections on ordinary top-level HTTPS pages. Exclude dialogs, forms, payments, access controls, security notices and primary content. In uncertain cases leave the page unchanged. Limit the first prototype to known page structures until false matches are measured.

**Distribution is part of the design.** The current unpacked manager is a developer path. For early tests provide a preconfigured disposable profile and disclose that setup is excluded. Before claiming consumer readiness, observe installation from an appropriate reviewed distribution channel on a fresh profile. The proposed lightweight build and public distribution are future work. Never require a second installation to use a personal change.

### Test the bet before building the platform

[Unhook](https://unhook.app/) already tailors YouTube. [Stylebot](https://stylebot.dev/) offers visual changes. [Zapit](https://chromewebstore.google.com/detail/zapit-click-to-remove-ele/ojgbipkkmfaiafopdfopmkjpeppdpkec) already advertises persistent hiding and undo. The question is whether Moss makes it easier to **keep, repair and reuse** a change on the sites someone actually visits.

1. Recruit 12 desktop users who do not write code or build extensions, six learners and six frequent readers. Include keyboard users and people who have abandoned an extension. Screen for a specific nuisance on at least three days in the past week. Record how many people were screened out and why.
2. Ask “Show me what you did the last time this got in your way.” Observe their workaround. Recreate it on a safe fixture if the site contains private data. Avoid leading with the idea of an extension.
3. Give each person two equivalent page tasks. Alternate order between Moss and their existing method or a relevant established tool. Ask them to keep an article usable, remove one distraction, revisit, restore and repair after a layout change. Measure time, prompts, wrong sections and misunderstandings about access.
4. Offer an optional seven-day trial on supported sites. Ask which change they kept, whether they used it on three separate days and what they would miss. Use a consented diary or local counts they choose to share. Record active visits where the user wanted the result. An idle installed extension earns no credit. Keep site names and page contents out of the research log.
5. **Proposed decision rule.** Continue if at least 9 of 12 independently hide the right section and save the rule within a minute from opening Moss, 10 can restore the section, 8 use the change on three days and at least 7 prefer Moss to their prior method for a stated reason. Report dropouts against the original 12. Any critical control hidden or change applied beyond consent blocks release. These are pilot criteria, not population estimates.
6. **If it fails**, distinguish setup refusal, unreliable targeting and lack of value. Fix setup or targeting before repeating that test. If existing tools win or usage disappears, test the line-break cleaner with a fresh note-taking group before investing in more hiding features. If most participants want a ready-made solution, keep creation secondary.

### The choice Moss should remove

People should get all three properties in one project.

| Property | First encounter | Proof a year later |
| --- | --- | --- |
| Simple to make | A reversible result on the current page without an account, AI or terminal | A second person changes one behavior without starting over |
| Native to the browser | Actual menus, keyboard commands and docked panels where supported | A browser update is tested against the same actions, with an explicit fallback for missing capabilities |
| Yours to keep | Local files, readable JavaScript, inspectable access and a standalone build | Restore on a clean machine and run the installed tool with Moss absent |

The design lesson from [Steve Jobs’s account of simplifying Apple’s product line](https://book.stevejobsarchive.com/) is to decide what gets left out. Mitchell Hashimoto [described a specific tradeoff in terminals](https://mitchellh.com/writing/ghostty-is-coming), built Ghostty as a daily application and held back the library API until it matured. [His later account of libghostty](https://mitchellh.com/writing/libghostty-1-0) describes an engine other applications can embed. For Moss that suggests three successive commitments.

1. **Win one daily task.** Keep a personal change working across repeat visits. Test the site changing underneath it and the person changing their mind.
2. **Make the underlying work reusable.** Studio and the CLI must agree on what will run, what it can access and how to test it. An editor or company build system should eventually be able to use just that engine.
3. **Let others extend it.** Publish a small compatibility suite and a portable action format once an independent implementation proves the boundaries. Keep browser-specific behavior explicit.

There is already good work in this field. [Automa](https://github.com/AutomaApp/automa) connects workflow blocks and describes standalone extension generation. [PixieBrix](https://docs.pixiebrix.com/developing-mods/sharing-mods/sharing-a-mod-with-your-team) supports team sharing. [WXT](https://wxt.dev/) handles cross-browser development and publishing. [Extension.dev](https://docs.extension.dev/templates) offers runnable starting projects. Moss’s hypothesis is that the **same small project can survive the trip from personal experiment to maintained software**. Test this against the tools people already use. A new builder is worth adopting only if less work is lost along that journey.

**Release one has boundaries.** Keep all existing [Studio features](docs/studio.md), [script workflows](docs/userscript-compatibility.md) and [CLI commands](ROADMAP.md). Test one personal change before expanding the consumer surface. Use the existing collector to prove Studio can handle state, and the counter and cleaner to prove simpler cases stay simple. Defer a marketplace, paid plans, hosted sync, an AI agent, a diagram editor, automatic publishing and new browser ports. Never require a manager install on the recipient's machine for a standalone extension.

## 1. What keeps going wrong

The [evidence register](docs/plan02-evidence.md) groups 78 issue openings across eight repositories, 22 additional field sources and eight follow-up discussions about everyday tasks. It includes people who succeeded and people who got stuck. The sample cannot represent everyone or measure prevalence. The priorities below reflect the cost of a mistake and how hard it is to recover.

| Person and recurring problem | Decision | Proof and work IDs |
| --- | --- | --- |
| Hobbyist with a [folder of source](https://www.reddit.com/r/learnprogramming/comments/lqpfxw/) or a [script that stopped](https://github.com/Tampermonkey/tampermonkey/issues/2844) | Let them try the task before any script setup. Identify the exact blocked step. | Finish the sample with script access off. Resume the same draft after permission changes. B03–B05, E03 |
| Reader whose [popup disappears](https://www.reddit.com/r/chrome_extensions/comments/1poeuve/) or [shortcut takes over editing](https://www.reddit.com/r/chrome/comments/10ngmno/) | Choose by duration and trigger. Keep keyboard shortcuts opt-in. | Switch away and back, recover input, test unassigned keys. C04, C06–C07 |
| Person using [a keyboard or screen reader](https://github.com/bitwarden/clients/issues/12529) | Put every operation in the focus order. Explain status in words. | Complete the first task with no pointer. No focus behind a dialog. C08, F09 |
| Collector with [truncated output](https://github.com/webclipper/web-clipper/issues/1356) or [missing saved work](https://www.reddit.com/r/OneTab/comments/1ra7f41/lost_all_tabs_in_an_update/) | Confirm the write, show limits, make backups readable. | Check item 101, Unicode, restart and fresh-profile restore. R01–R09, E07–E08 |
| Script author [iterating with AI](https://github.com/violentmonkey/violentmonkey/issues/2782) or [moving scripts](https://github.com/violentmonkey/violentmonkey/issues/2799) | Preserve selection, choose what to export, review edits to one function. | Import twice, keep local edits and exclude a private fixture. D04–D06, E11 |
| Developer facing [reload tradeoffs](https://github.com/wxt-dev/wxt/issues/975) or [invisible warnings](https://github.com/wxt-dev/wxt/issues/2860) | Give each failure an action ID, context and fix. Control reload scope. | Preserve a second tab's unsent form and reproduce the same error via CLI. E06, E09, H02 |
| Site customizer with [slow pages](https://github.com/darkreader/darkreader.org/blob/main/src/help/topics/en.md) or [broken styles](https://github.com/obsidianmd/obsidian-clipper/issues/1032) | Make changes removable. Prefer native surfaces for persistent tasks. | Repeated mount and teardown, per-site pause, hostile CSS. F01–F02 |
| Operations specialist with [broken triggers](https://github.com/AutomaApp/automa/issues/2174) or [unavailable integrations](https://github.com/AutomaApp/automa/issues/2179) | Show last successful step and a manual route. Keep a local copy. | Recover after restart or outage without repeating a write. F05, F07–F08 |
| Independent publisher facing [store review](https://www.reddit.com/r/chrome_extensions/comments/1q7djyu) and [urgent fixes](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/3vu1LK0pXpE/m/sJDmYnu4DgAJ) | Package evidence, release history and a recovery procedure. | An unfamiliar maintainer can make the next build and rehearse rollback. E10, G01–G05 |
| IT reviewer facing [broad access](https://www.reddit.com/r/sysadmin/comments/1m0kj7c/) and [unexpected forced installation](https://www.reddit.com/r/Intune/comments/187xlao/) | Separate manager and output permissions, proposed policy and observed behavior. | Reviewer spots one unexpected host and rejects that candidate. G03, G06–G09 |
| Support team responsible after [a publisher changes hands](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/-gCgxhjy5b4) | Ship owner, support path and recovery evidence with team releases. | A successor reproduces a failure without seeing customer text. G05, G10 |

### What the current Moss code tells us

Baseline at Git revision `94c9054`. The observations below combine source review with local Node probes of generated files and a mock storage worker. These are engineering findings, separate from the public reports.

| Finding | Why it changes the plan |
| --- | --- |
| The [manager manifest](manifest.json) has broad host access and userScripts. The compiled counter has no declared permissions. | Keep the consumer path separate from the full manager. Verify each package independently and retain the manager for script authors. |
| A [preview submission](src/studio/studio.js) can update the saved sample. A synthetic marker used as the sample appeared in generated view.js for the counter and collector. | Separate temporary trial text from the authored example before inviting people to paste real work. Check every export and the copied AI task. |
| The [preview worker](src/studio/sandbox.js) returns a fixed entry and count. The [installed worker](src/lib/studio-capabilities.js) writes actual entries. | A sample save must update a simulated list that survives changing views. Keep the preview isolated. |
| With 101 numbered appends the generated worker retained 100 items, from 101 back to 2. | At capacity, stop the new write and offer export or explicit removal. Never silently evict item 1 in the redesigned collector. |
| Compiling the [five-place collector](src/lib/studio-templates.js) and a menu-plus-panel variant produced the same five grants. [Page dispatch](src/lib/studio.js) still reads a selection and injects a toast. | Reducing choices alone does not reduce access. Use [menu event text](https://developer.chrome.com/docs/extensions/reference/api/contextMenus) and panel feedback for the new default. Test the three-grant target below. |
| The compiler emits extension version 1.0.0. The [current report](tools/moss-report.js) merges required and optional grants into shared lists. | Introduce explicit release versions and precise access comparisons before a team pilot. |
| [Studio’s .moss export](src/lib/studio.js) compiles only a compatible page placement. | For a multi-place project, show what the .moss copy will omit before saving. Never imply a browser side panel moved into a userscript. |

## 2. Which extensions should the pieces support?

[Google’s 2023 selection](https://blog.google/products-and-platforms/products/chrome/favorite-google-chrome-extensions-2023/) spans translation, accessibility, shopping and workflow capture. [The 2025 selection](https://blog.google/products-and-platforms/products/chrome/our-favorite-chrome-extensions-of-2025/) adds document assistants and creative editing. These are curated examples. Combine them with [DailyScripts](https://github.com/vididvidid/DailyScripts), local [browser recipes](docs/browser-recipes.md) and the reports above. Build reusable behavior across families before adding niche integrations.

| Job and examples | Default experience | Reusable pieces | Delivery |
|---|---|---|---|
| Count, clean or convert text | Popup | Input, transform, result, copy | Studio baseline |
| Collect quotes, YouTube notes | Selection menu → side panel | Selection, source link opt-in, local list, search, undo | Studio baseline |
| Adjust one site, rotate a photo, print a problem | On-page control | Site picker, target, reversible change, reset | Pilot hiding, then evaluate others |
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

This table covers the creator catalog. The personal-change pilot comes first. Delivery marks redesign priorities. Existing capabilities remain available. A family earns a starter when two different projects can use its parts and someone can complete the task without learning the underlying browser API.

## 3. Cut the decisions that come too early

| Current source observation | Proposed change | Preserve |
|---|---|---|
| [Dashboard](src/dashboard/index.html) presents Script, Extension, Module and Import together | In the manager give first-time creators **Create extension**, **Open project** and **Import script**. Returning users land on recent work. | Direct script and module creation in a visible Create menu, editor shortcuts and deep links |
| [Studio](src/studio/index.html) opens a working counter alongside starter, placements, field configuration and appearance | Keep the working sample. Lead with a task and its result. Show properties only for the selected part. | Blank project, all nine placements and multi-action bindings |
| [Collector starter](src/lib/studio-templates.js) combines five placements and binds clear to options | Start new collectors with menu and panel. Put **Clear saved items…** in the collection with count and confirmation. | Existing bindings on import, with a review warning for destructive actions |
| Studio puts logic below components and access at the bottom | Keep **Edit action** beside the selected result and an access summary beside **Build** | Full source, exact grants and isolated sample runner |
| Source, developer project, extension and .moss downloads occupy two areas | One **Build** sheet organized by destination. Project backup stays in File. | Every existing file type |
| [Popup](src/popup/popup.html) combines global state, page scripts and access warnings | Use the [three-view launcher](#the-new-launcher). Separate the site grid, grouped library and creation tasks. Keep **Pause all** visible. | Global emergency stop and individual choices |
| [Studio CSS](src/studio/studio.css) defines a separate palette and large title while [manager tokens](src/ui-tokens.css) already exist | Share typography, focus, spacing and semantic colors. Keep project styling independent. | Light, dark, system and editor size preferences |

## 4. The first five minutes in Studio

### First open

~~~
Moss                                                   Open project

What would you like to make?

Save selected text           Count words              Clean up text
Keep quotes beside           Get a quick answer       Fix spacing without
the page you’re reading.     from the toolbar.        leaving the page.

Start with a popup, panel or menu…                    Import script
~~~

**Two doors, one project.** From the manager dashboard, **Create extension** opens this chooser. In the lightweight build, **Customize** opens only the visual rule editor and skips the chooser. Export a data-only recipe for full Studio. The lightweight build never accepts executable scripts. People who already know they need a popup can start with a placement. The task and placement paths edit the same source. After the first project, show **Continue Reading notes** with its last successful save and keep Create visible. Preserve a direct path back to Scripts for manager users.

**Setup belongs at the moment of need.** The unpacked guide shows the folder containing manifest.json, the Extensions menu and reopening steps. Keep sample creation usable with script access off. Only a manager task using [Chrome user scripts](https://developer.chrome.com/docs/extensions/reference/api/userScripts) needs that setup. Recheck after returning from Chrome settings. When the state is unknown offer a check, never guess that company policy is the cause.

| Moment | What the person does | What Moss shows | Recovery |
| --- | --- | --- | --- |
| 0–15 s | Choose **Create extension → Save selected text** | A sample article with a preselected sentence and a panel titled Reading notes | Choose another starter without replacing an edited draft |
| 15–60 s | Activate **Save selection** on the sample | The exact sentence appears once. **Saved in this sample · Undo** is announced. | Empty selection explains how to select text. Reset clears only the sample collection. |
| 1–2 min | Rename the command or open **Edit action** | The matching menu changes immediately. Input, rule and result stay together. | Undo restores label, binding and focus. A broken action keeps the last working build. |
| 2–3 min | Choose **Build → Chrome extension** | A preview of the menu, the three access reasons, local storage limits and **Download ZIP** | Show the specific part responsible for unexpected access. Edit it and rebuild. |
| 3–5 min | Extract, load the folder and select a sentence on a normal test page | The actual right-click command saves it. Open the panel from the extension icon and find it again. | Offer checks for the wrong folder, hidden icon, unsupported page and blocked install. Studio cannot certify another extension was installed. |
| A week later | Open the saved project and change the rule | Changes since last build, a fresh test and instructions to reload the same unpacked folder | Keep previous files and data backup. A different profile or extension identity needs an explicit restore. |

Times are design targets. Start the install clock on entering Studio. Measure installation of Moss itself separately. The three actions cover the first sample. Browser installation and publishing are separate tasks.

### One behavior from first try to daily use

Default to preserving selected text exactly, including whitespace. Let a creator choose **Remove extra spaces** or edit the single transformation. For the support example, show a synthetic case number.

~~~js
return input.text.replace(/^Case #/, '').trim();
~~~

This is the proposed transform body. Input `Case #A-104 ` should become `A-104`. The existing action API also supports user-written side effects. In the new starter, Moss handles validation, storage and feedback outside the pure transform. An existing custom action that calls `studio.append` must never receive a second automatic append.

| State | What the user should see | Required behavior |
| --- | --- | --- |
| Sample | **Sample only · Try another sentence** | Trial data stays in memory. Only **Use as example** can put it into project source. Show included examples at export. |
| First installed save | **Saved · 1 item** in the panel | Use the text Chrome supplies with the menu event. Persist only the transformed selection and a local item ID. Discard other event fields. |
| Panel closed | An updated toolbar badge and a last-result message when reopened | A closed or hidden panel never prevents saving. No automatic page injection. |
| Second deliberate save of identical text | Two independently removable items | Separate gestures get distinct IDs. A retry of the same operation reuses its ID. Undo removes exactly the intended item. |
| Blank, too long or full | **Nothing selected**, **Selection too long** or **100 items saved · Make room** | Reject before writing. Test 4,000 and 4,001 UTF-16 units, including emoji. Provide export and removal. Avoid splitting characters. |
| Storage failed or worker interrupted | **Couldn’t confirm the save · Check saved items** | Read the stored operation ID before claiming success or retrying. Never log the selection. |
| Undo or clear | **Undo save** for a single item, **Delete 12 saved items?** for bulk removal | Refresh the count if anything changes before confirmation. Cancellation writes nothing. Announce the result to all open panels. |

**Access budget for the default standalone collector.** Exactly `contextMenus`, `sidePanel` and `storage`. Zero host patterns, content scripts, external messages or network destinations. Use the [native panel](https://developer.chrome.com/docs/extensions/reference/api/sidePanel) and the toolbar icon. Offer on-page feedback or a shortcut as separate choices with their own access change. Inspect the actual manifest and exercise the installed menu. A lower grant count alone cannot establish what arbitrary custom code does.

### The same project at work

A creator sends the editable project and synthetic fixture to a developer. The developer checks a single rule in Git and generates a standalone candidate. The reviewer receives a separate summary of required access, changed hosts, local data, limits and test evidence. A colleague receives only the approved tool through the organization’s chosen channel. Support can ask for the version and last failed step without asking for case contents. No enterprise setup screen appears during personal creation.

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
- The toolbar follows the [launcher design](#the-new-launcher). Keep Studio controls off the site grid. Open the full manager deliberately from the Moss menu.
- Settings groups are **Running scripts**, **Appearance**, **Editor**, **Updates**, **Backups** and **Connections**. Search by old terms as well. Show current value, default, effect and reset per group. Exclude saved credentials from generated settings and logs. Warn authors to inspect their own source for embedded secrets.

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

Use [Chrome’s popup behavior](https://developer.chrome.com/docs/extensions/develop/ui/add-popup) and [permission model](https://developer.chrome.com/docs/extensions/develop/concepts/declare-permissions) as constraints. Default to one recommended combination. **Add another place** reveals the others. Switching placement preserves actions, content and settings. Preview a migration before removing anything incompatible. Cancel restores the prior state.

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
| Selector | Which part? | Choose this section |
| Persist rule | Remember on this site | Allow / Only this time |
| Remove rule | Show again | Undo |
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

## 8. One engine for Studio, the CLI and other tools

**A part is more than a control.** A Save button without a storage policy, an error state or a working keyboard route leaves the hard work to every author. Ship the behavior together. Each part declares a stable ID, version, accepted inputs, outputs, supported places, effects, access, lifecycle, example and failure tests.

| Piece | Reading notes | Reuse in the second project |
| --- | --- | --- |
| Trigger and input | Context menu supplies selected text | A toolbar popup supplies typed text |
| Action | Keep the quote, or remove a case prefix | Apply the same transformation to typed text |
| Effect | Save once to the local collection | Skip persistence for a one-time answer |
| Result | Panel list with search and Undo | Inline result with Copy |
| Test | Event, stored value, close and reopen | Same input and transform give the same text, with no storage grant |

Only changing the surface must preserve the action. Removing a behavior must remove its unused permissions and generated code. Warn before dropping incompatible effects. A saved group gets new instance IDs and an explicit map of missing actions. Show the delta before inserting a group into another project.

### Boundaries worth keeping for a decade

~~~
Studio      CLI      future editor or company build
   └─────────┴───────────────┘
             │  project source + target
             ▼
  validate → plan access → produce files and report
             │
             ├─ isolated preview with synthetic effects
             ├─ packaged Chromium extension with native effects
             └─ compatible on-page .moss copy
~~~

- **Source.** Keep studio.json as the editable visual source, moss.json as the developer build descriptor and .moss as an editable script. Keep hand-authored userscripts in the script editor. Preserve project schema version, release version and generator version separately. Open unknown newer formats read-only with Save a copy. Never silently discard fields.
- **Compiler.** Start from [validate_studio and compile_studio](src/lib/studio.js), [actions](src/lib/studio-actions.js), [components](src/lib/studio-components.js), [templates](src/lib/studio-templates.js) and [capabilities](src/lib/studio-capabilities.js). Split only where a second consumer needs a boundary. The core accepts data in memory and emits files and diagnostics. It must run without a browser, filesystem, network, account or AI. Keep browser API calls in the generated runtime and filesystem operations in the CLI.
- **Simulation.** Keep untrusted transforms inside the [existing bounded sandbox](src/studio/sandbox.html). Pass synthetic collection state and accept a validated proposed change only on successful completion. Reset state on project switch. Never expose a general bridge to installed capabilities. A simulated result is labelled as such.
- **Installed behavior.** A single generated writer serializes changes. Commit entries plus operation identifiers together. Treat [worker restarts](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle/) as normal. Expose a durable result for local writes. An uncertain external send requires reconciliation or explicit user choice before replay.
- **Diagnostics.** The same failure in Studio and CLI should carry a stable code, source path, action ID, step, severity, plain-language remedy and test status. Example — `COLLECTION_FULL`, action `save`, step `store`, “100 items saved. Export or remove an item, then try again.” Exclude input, URLs and raw exceptions from the default support copy.
- **Independent adoption.** First prove an offline read-only inspector that accepts a project and returns its access plan. Then let an editor author use the same interface without importing Studio internals. Publish a stable library only after compatibility tests and an outside integration. No rewrite or new language is assumed.

### The edit loop, with or without AI

Click a result and open the associated action. Pick a built-in transform or edit its function. Keep input, expected output and actual output together. Run only on request. Compare the code and access change before accepting it. Retain an undoable previous version. External assistants can receive a reviewed task with a synthetic example, the contract and the expected result. The manual route and file-based route must work with no MCP server, Puppeteer, network or model.

Treat a generated-file edit as a possible fork. Show differences before regenerating. Offer **Build into a new folder**. Make clear which changes can be reopened visually. Arbitrary JavaScript stays editable as code.

### Build destinations

The consumer route ends at **Remember on this site**. Build choices below belong to full Studio.

| Choice | Artifact | Required explanation |
|---|---|---|
| Run in Moss | .moss | Only compatible page projects. Explain incompatible placements and offer a separate compatible copy. |
| Chrome extension | ZIP | Extract and load the folder containing manifest.json. Include a real trigger checklist. |
| Continue in an editor | Developer ZIP | Identify moss.json, editable source, generated files and local build command. |
| File → Save editable project | studio.json | Reopen in Studio. Exclude live collections and saved credentials. Review authored code and examples for sensitive values. |

Show access as **feature → reason → scope → when → remove**. Compare with the last build. Separate manager grants from exported grants. Show the raw manifest with the reason for each entry. Keep device emulation, native connections and external messaging opt-in. Simulate sensitive actions with synthetic data. Show any unknown custom-code data flow as unknown.

## 9. Implementation sequence

Start with **N01**. Each ID below is a separate reviewable change or research record. Keep this plan’s IDs when creating issues. At each code step, run the targeted check plus repository tests. Record Node, Chromium and human results separately. Keep the old route usable. For the manager redesign, start L01 alongside the baseline. A research step only closes with real observations. N01 and A02 can run alongside the baseline and data protection work.

| Order | What to demonstrate | Work to pull | Decision |
| --- | --- | --- | --- |
| 1 | A reader hides one section, revisits the page and restores it | N01–N10 | Decide whether to continue, repair or test the cleaner. No full dashboard rewrite yet. |
| 2 | An existing creator can trust the result and recover a mistake | A01–A04, R01–R09, D06, E04, E07–E08 | Prioritize trial-data leakage and silent loss immediately, independently of recruitment. |
| 3 | A working change becomes editable without starting over | N11–N12 if validated, B01–B07, C01–C04, C08, D01–D04, E01–E03 | Show the actual user change plus the Studio collector on a clean profile. |
| 4 | Existing work still runs and can be supported | L01–L10, C05–C07, C09, D05, E05–E06, E09–E11, F09–F10 | Keep the previous route until parity and migration checks pass. |
| 5 | A second audience gets sustained value | Select F01–F08 by observed tasks. Run G01–G10 for a real team pilot. | Each addition must remove observed work. Recheck F09 after every catalog change. |
| 6 | Another tool can use the same engine | H01–H06 | Promise stability only after outside adoption and upgrade tests. |

### Implementation evidence

The checked items have local implementation and verification evidence. The local pilot prototypes are independent packages. Their availability does not indicate approval for public distribution. Open items
include work with partial coverage. The [personal build](docs/verification/personal.md),
[launcher runs](docs/verification/launcher/README.md), [Studio checks](docs/verification/studio/README.md),
[rebuild](docs/verification/rebuild.md), [rollback](docs/verification/distribution.md)
and [support reproduction](docs/verification/support.md) record the test scope.

The current checkout includes [local prototypes](examples/pilots/README.md).
The public catalog expansion and rollout decision depend on the participant
studies. The organization and independent integration steps need outside
reviewers. The [format proposal](docs/verification/format.md) is available
for that review. The [review declarations](docs/verification/collector-evidence.json)
can be supplied to the CLI with `--evidence`. The classic list is available in Settings → Popup → Toolbar layout.

### N. Prove the everyday job

- [ ] N01 Record at least six recent examples of a repeated nuisance and current workaround from eligible participants. Include people who prefer existing tools.
- [x] N02 Build two offline article and lesson fixtures plus changed-layout versions. Mark controls that must always remain visible.
- [x] N03 Prototype the one-action popup in a minimal package. Inspect its manifest independently of the manager. No required site access on install.
- [x] N04 Implement pointer and keyboard selection on fixture sections. Assert Escape leaves the underlying page untouched.
- [x] N05 Apply a reversible temporary hide. Restore the original layout and focus with Undo. Refresh clears the trial.
- [x] N06 Add explicit per-site persistence. Verify refusal, restart and a second unapproved host.
- [x] N07 Test missing, ambiguous and changed targets on reload and in-page navigation. Skip uncertain matches and offer re-selection.
- [x] N08 Implement show, pause and forget. Check access revocation, stale tabs, multiple saved rules and no automatic reload.
- [ ] N09 Run the 12-person comparison, then the seven-day follow-up. Publish consented aggregate counts, including failures and people who leave.
- [ ] N10 Write the continue, repair or change-of-direction decision against the thresholds above. If continuing, validate installation separately before public release.
- [x] N11 Open a validated rule in the restricted visual editor. Change its label and restore the previous version.
- [x] N12 Export a data-only recipe and open it in full Studio with access disabled. Reject executable fields and unknown schema versions. Verify matching behavior on both fixtures after fresh consent.

### A. Measure and protect the current product

- [x] A01 Capture fresh, returning, blocked and offline screens at desktop and narrow widths. Record current decisions, time, errors and keyboard path for the counter and collector.
- [ ] A02 Run the [existing first-use protocol](docs/studio.md#first-time-usability-check) with three independent newcomers. Record misses and assistance separately from automation.
- [x] A03 Freeze representative studio.json, .moss and developer ZIP fixtures. Reopen and compare output behavior and permissions.
- [x] A04 Add a reversible design switch. Verify switching back retains unsaved work or offers a recovery copy.

### L. Replace the manager list with the launcher

The offline study is a design reference. Check off each item after its full verification, including the human tests where specified. The classic list is the default. Choose Grid and favorites under Settings → Popup → Toolbar layout to try the grid. The reversible rollout and comparison with the former list are still due. Each step must preserve the current manager route behind the reversible switch in A04.

- [x] L01 Capture the old popup with 0, 2, 9, 20 and 100 tools. Record time and mistakes finding a named tool, pausing and executing a command. See the [classic launcher baseline](docs/verification/launcher/README.md) for scripted timings and outcomes. L10 records participant mistakes.
- [x] L02 Normalize scripts, actual runtime status and live commands by stable ID. Verify site matches, exclusions, disabled preferences, background tools, duplicate names and removed commands.
- [x] L03 Add the fixed header and three destinations. Check tab changes, unsupported pages, global stop, Resume and keyboard focus.
- [x] L04 Build the six-tile grid and pager. Test counts from the example table, last page deletion, page restoration and the 18-icon ceiling.
- [x] L05 Persist order and three favorite IDs locally. Test cancel, replace, unpin, uninstall, restricted sites and restart without reshuffling or losing tools.
- [x] L06 Build the grouped library with folder previews and bottom search. Test aliases, disabled tools, command names, zero results and Back after search.
- [x] L07 Connect tool cards and commands. Verify one invocation per click, no execution on inspection, a denied grant, a stale tab and an explicitly confirmed destructive fixture.
- [x] L08 Connect the four Create choices to working examples. Check that a personal build offers only supported tasks and no executable imports.
- [x] L09 Verify long names, missing icons, dark and forced colors, right-to-left text, keyboard-only input, screen reader, 200% zoom and 320 px width. Require mouse paths for every primary operation. See the [launcher verification](docs/verification/launcher/README.md).
- [ ] L10 Compare the new launcher against the existing list in a fresh 20-tool session. Publish the results and any regressions before changing the default.

**Launcher study.** Recruit six non-programmers, three script users and three maintainers. Alternate which layout comes first using equivalent named tools. Ask each person to find a familiar tool, discover one by its purpose, pin it, open it again, pause everything and undo a mistaken choice. Use mouse-only trials and separate keyboard and assistive technology checks. Record success, time, clicks, help, mistaken activations and what each person believes Pause affects. Proposed gate — at least 10 of 12 find a named tool unaided in 10 seconds, all 12 can stop Moss, nobody triggers an unintended change, and median retrieval time improves over the list. Publish results per group. If a group regresses, revise the affected view and repeat. This study is separate from the seven-day personal utility pilot.

### R. Fix fidelity and data loss in the current Studio

- [x] R01 Add characterization fixtures for the counter, five-place collector, two-place collector and a unique temporary input. Record generated permissions and files.
- [x] R02 Separate trial input from authored examples. Check the marker is absent from saved drafts, source, both ZIPs, .moss, support text and copied instructions unless explicitly included where allowed.
- [x] R03 Share validation and capacity rules for the new collection. Check blank input, line breaks, emoji and both length boundaries.
- [x] R04 Replace the fixed preview response with isolated per-project sample state. Verify Save → switch view → Undo → Reset. Timeout commits no changes.
- [x] R05 Add stable item IDs and explicit capacity errors. Read existing string lists without mutating the original. Verify item 101 leaves all 100 previous items intact.
- [x] R06 Serialize writes with operation IDs. Interrupt before and after commit, retry once and check exact contents from two panels.
- [x] R07 Add the selection-event route without page injection. Compare the default three grants to the counter's zero and the legacy collector's five.
- [x] R08 Add panel refresh, closed-panel status and Undo by ID. Two identical selections remain independently removable. Keep authored append actions single-write.
- [x] R09 In Chromium exercise a real menu, close and reopen the panel, restart, rebuild and reload. Compare saved text to the preview fixture and verify zero outgoing requests from the default project.

### B. Give the first session one purpose

- [x] B01 Share typography and color tokens across manager and Studio. Compare both themes and editor settings.
- [x] B02 Add the first-use and recent-work dashboard states. Reach existing script and module workflows by keyboard.
- [x] B03 Separate manager-off, unavailable user scripts, disabled script and excluded page messages. Verify each recovery route.
- [x] B04 Add the task chooser with counter, cleaner and collector. Keep a blank start and all existing starters searchable.
- [x] B05 Create the sample article with keyboard-selectable text. Verify reset leaves real data untouched.
- [x] B06 Add the two-place collector default for new projects. Load an older five-place project without changing it.
- [x] B07 Show saved item, Undo and empty state. Verify repeated save and undo produce the expected count.

### C. Build around the live result

- [x] C01 Implement the responsive preview shell. Test 1440, 1024, 760 and 320 px widths with long project names.
- [x] C02 Connect outline, selected part and inspector by ID. Verify Try and Edit never invoke each other.
- [x] C03 Move labels, spacing and theme to scoped properties. Verify changing project theme leaves Moss unchanged.
- [x] C04 Add placement demonstrations for popup, panel and menu. Test click-away, panel continuity and empty selection.
- [x] C05 Add page, preferences and new-tab demonstrations. Verify page exclusions and override explanation.
- [x] C06 Add shortcut, toolbar and schedule simulations. Explain conflicts and distinguish suggested shortcuts from installed assignments.
- [x] C07 Add placement change preview. Cancel and undo must restore bindings, access and input.
- [x] C08 Add keyboard insertion, moving, duplication and deletion. Preserve focus and announce new position.
- [x] C09 Make saved groups portable. Test missing actions, duplicate IDs and a second insertion in another project.

### D. Make one function enough

- [x] D01 Open the action from its control. Display sample input, code and output together. Return without losing selection.
- [x] D02 Add built-in transforms with editable examples. Verify the same input produces the same result in preview and export.
- [x] D03 Show expected versus actual, syntax location, timeout and retry. Keep the last working output available.
- [x] D04 Show which controls use an action. Prevent dangling bindings on rename or removal.
- [x] D05 Add reviewed coding instructions and a local paste-and-compare flow. Test entirely offline with synthetic data.
- [x] D06 Show saving, saved, failed and conflicting draft states. Simulate quota failure and two editing tabs.

### E. Deliver and recover

- [x] E01 Show access reasons at selection time. Compare removing a feature with the actual manifest diff.
- [x] E02 Add the destination sheet. Verify all four files reopen or install as advertised.
- [x] E03 Add the unpacked install checklist and update path. Test on a clean profile and after a second build.
- [x] E04 Move destructive collection actions behind a scoped confirmation. Cancel, verify counts and test keyboard focus.
- [ ] E05 Switch the manager default only after L01–L10 pass. Keep rollback and verify global stop after migration.
- [x] E06 Add affected-tab preview and reload choice. Preserve explicit existing preferences. Check a second tab with unsaved text.
- [x] E07 Add versioned project recovery snapshots, bounded retention and export before migration. Restore in a different profile.
- [x] E08 Add separate collection backup and restore preview with duplicate handling. Verify cancellation makes zero writes.
- [x] E09 Add local diagnostics with redacted default output. Test denied access, unavailable trigger, worker restart and stale tab.
- [x] E10 Add package checks for missing assets, unintended hosts and potential remote code. Report uncertainty and never guarantee store approval. Check the [remote code guidance](https://developer.chrome.com/docs/extensions/develop/migrate/remote-hosted-code).
- [x] E11 Add a selective manager backup. Omit a private fixture, reimport the rest twice and verify local edits and selection survive.

### F. Expand only after the first workflow passes

- [x] F01 Reuse the validated site rule in a reversible Studio starter, or defer if the pilot fails. Test navigation, hostile CSS, pause and complete cleanup.
- [x] F02 Reuse its site controls for a reading aid. Measure idle work and interaction delay on a large changing fixture.
- [x] F03 Build a tab-session starter. Restore a subset and skip duplicates without closing originals.
- [x] F04 Build a focus new-tab starter. Verify preference persistence and explain how to restore the previous start page.
- [x] F05 Bring the existing recorder into the new shell. Exercise Stop, failed target, viewport mismatch and companion closure.
- [x] F06 Add a scoped cleanup starter with a dry run. Test only on disposable profiles containing synthetic data.
- [x] F07 Add a change monitor using a local fixture. Stop the worker between checks and verify no duplicate alert.
- [x] F08 Add a translation-style provider interface with a local fake. Verify cancellation and zero outgoing traffic by default.
- [x] F09 Audit the full catalog with keyboard, screen reader, zoom, forced colors, RTL and offline checks. Log real failures. See the [Studio catalog checks](docs/verification/studio/README.md) and [Orca results](docs/verification/screen-reader.md).
- [ ] F10 Repeat the newcomer study and publish the comparison. Retire the old route only after migration and recovery pass.

### G. Hand a working tool to a company

A company pilot begins with a local, synthetic case-number formatter. An operator needs fewer steps, a reviewer needs evidence and a maintainer needs an exit path. Keep customer data out of the sample. A team can use its own source control, policy and approval systems.

- [x] G01 Separate the source schema from the extension release version. Validate the next version against the last candidate and the [store update rules](https://developer.chrome.com/docs/webstore/update).
- [x] G02 Rebuild a candidate twice from clean checkouts. Compare file contents, normalized ZIPs, generator version and shipped dependency inventory. Document any difference.
- [x] G03 Extend [report and diff](tools/moss-report.js) with required versus optional grants, hosts, matches, external origins, native hosts and access reasons. Catch a grant promoted from optional to required even with identical names.
- [x] G04 Generate a local review folder with purpose, data flow, storage duration, deletion process, custom-code unknowns, changed access, test evidence and unresolved findings. Check against current [store policies](https://developer.chrome.com/docs/webstore/program-policies/policies) and [data guidance](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq). Human review remains necessary.
- [ ] G05 Record product owner, support contact and backup maintainer. A second person verifies [publisher access](https://developer.chrome.com/docs/webstore/share-ownership) and rebuilds without the author's credentials.
- [x] G06 Document personal, store and [managed distribution](https://developer.chrome.com/docs/extensions/how-to/distribute) separately. Rehearse an [admin request](https://support.google.com/chrome/a/answer/10405494?hl=en) and its refusal without bypassing policy.
- [ ] G07 For a participating organization only, prototype one read-only [managed preference](https://developer.chrome.com/docs/extensions/reference/api/storage). Exercise absent, valid and invalid policy. Label controlled settings with the support path.
- [ ] G08 Run an approved test-group rollout. Record browser version, intended and observed installation state, active release, failed trigger and stop criterion. Halt on lost work or unexpected access.
- [x] G09 Rehearse a bad update on disposable profiles. Restore compatible data and practice the [store rollback procedure](https://developer.chrome.com/docs/webstore/rollback) on paper. Check the last known stable reader can still open the new data. Store rollback alone cannot restore user data.
- [ ] G10 Give support a redacted incident summary and a synthetic reproduction. A colleague must isolate a permission refusal, a stale tab and a failed provider without private page contents.

A report can say **Observed in Chromium**, **Simulated**, **Declared by author**, **Unknown** or **Not run**. A manifest cannot establish every behavior of arbitrary JavaScript. Any change to the reviewed package invalidates its review record. Build never submits, deploys or sends a report.

### H. Earn an independent engine

- [x] H01 Establish input and output fixtures for a pure transform, a stored collection, a site rule and an unsupported target. Include an older project and expected failure.
- [x] H02 Run the same fixtures through Studio and the CLI. Compare planned grants, generated files and diagnostic codes. Investigate every mismatch.
- [x] H03 Extract the smallest shared operation needed by a separate offline access inspector. Verify the inspector can read a project without executing its authored code or importing the DOM.
- [ ] H04 Ask an independent developer to integrate it into an editor or build system using only the documented entry point. Record missing interfaces and unnecessary dependencies.
- [ ] H05 Publish a versioned format proposal, example files, offline fixtures and migration guide when a second consumer succeeds. Preserve unknown newer input without destructive conversion.
- [x] H06 Rebuild and test an older project from an archived release without a hosted Moss service. Promote a stable API only after external users can upgrade without rewriting their actions.

## 10. How to decide whether to ship

The personal utility uses the separate 12-person pilot above. This table covers the Studio redesign. Proposed targets are subject to a measured baseline. Collect results locally with consent. Record abandonment and assistance. A scripted speed measurement cannot stand in for human comprehension.

| Test | Release decision |
|---|---|
| First successful sample | At most three purposeful activations from Dashboard. Use the three-person word counter protocol for the baseline. Use three fresh newcomers per task for the redesigned counter and collector. Each completes their assigned task within 60 seconds unaided. Report individual times. |
| First installed result | Each tester completes the assigned task in the actual exported extension within five minutes from Studio. Reopen the collector to verify the save. Time initial manager setup separately. |
| Understanding | Before build, each person can identify the trigger, data location and permission scope. Fix any dangerous misunderstanding. |
| One change | A beginner can change a label without opening code. A developer can change a transform in one function without editing a manifest. |
| Continuity | Zero silent data loss across reload, cancellation, failed save, denied access, migration and interrupted build fixtures. |
| Performance | Set a baseline on a named low-end machine. Target under 100 ms for routine local UI feedback at p95 across 100 interactions. Report build time separately. |
| Fidelity | Exercise all nine placements in Chromium. Compare actual triggers, labels, results and grants against the preview contract. Label simulated behavior. |
| Regression | Run npm test, npm run check, npm run test:browser and relevant userscript fixtures. Include real FollowMe and a plain userscript. Use disposable profiles for destructive tests. |

Small moderated studies are an early usability check. Follow with a broader mix of keyboard users, non-programmers, script authors, returning maintainers and people who previously abandoned setup. Give them goals without naming controls. Ask where they hesitated, what they expected and how they would recover.

## 11. Ten-year stewardship

**Measure useful changes people keep.** For a consented cohort, count people whose change still works and who choose to keep it after 30 days. Report the original cohort, participants lost to follow-up, unwanted changes, broken rules and successful restores separately. For creators, measure a second successful edit and rebuild by someone else. For companies, measure whether a reviewer can explain a release and a successor can recover it. Downloads, generated code volume and catalog size cannot answer these questions.

| Horizon | Commitment | Evidence required to move forward |
| --- | --- | --- |
| First 30 days | Observe annoyances, prototype temporary change and Undo. Capture Studio regressions. | People point to real recurring work. Both happy path and mistaken choice are reversible. |
| Days 31–90 | Compare the smallest useful personal change with existing solutions. Fix trial privacy and collection loss in the current builder. | Publish the pilot decision and missing evidence. If recruitment or distribution lags, keep the claim unproven. |
| Year 1 | Ship one validated daily task through an appropriate channel. Connect it to Studio. Prove a second task reuses a part. | Same source survives a return visit, one change, a real update, recovery and independent use. |
| Years 2–3 | Test handoff from an individual to a maintainer. Offer a portable review folder and a limited independent reader. | A team accepts or rejects a build for a specific, testable reason. An outside developer opens its source without the dashboard. |
| Years 4–6 | Stabilize proven interfaces. Evaluate a second browser only against measured demand. | A browser adapter passes the shared cases, documents unsupported behavior and has a maintenance owner. Retire failed experiments. |
| Years 7–10 | Keep old work editable through browser and dependency transitions. | Migrate the oldest supported project on a clean machine. Verify examples, permission changes and restored data. |
| Year 11 onward | Rehearse handing the project to new maintainers, including a possible end to hosted services. | A successor can rebuild the engine, run the compatibility suite, export readable rules and preserve data without the original team. |

### Rules for saying no

- If a built-in site setting already solves the job more easily, teach that route. If a specialist tool wins the comparison, record why.
- If a feature adds a permanent first-screen choice, identify the decision it removes or harm it prevents. Otherwise keep it in Customize.
- If an action needs more access, show the difference before consent. No speculative permission for a future feature.
- If a part has only one use, keep it in the recipe until a second use proves what is shared. Keep the catalog small enough to search by task.
- If a proposed AI feature cannot explain the change, show a test and preserve the prior version, defer it. A tool must still work when a model or account disappears.

Every quarter, review closed issues, failed installs, support cases and successes using the [evidence method](docs/plan02-evidence.md). Publish one decision changed by evidence and one unresolved risk. Every year, test a frozen project, inspect obsolete grants, practice an offline restore and update the browser compatibility table. The long-term promise is continued access to source, examples and data. Browser vendors may retire capabilities. When that happens, explain what stopped working, preserve the original and offer the closest tested migration.
