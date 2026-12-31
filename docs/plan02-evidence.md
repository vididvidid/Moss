# What breaks when people build and use browser extensions?

Research notes for [Moss 02](../plan02.md) · 31 December 2026

**Three observations changed the design.**

1. Someone asked how to keep a popup alive during setup in [2010](https://stackoverflow.com/questions/4146930/how-to-keep-google-chrome-extension-popup-open). Another developer still ran into the focus problem in [2025](https://www.reddit.com/r/chrome_extensions/comments/1poeuve/). Chrome [closes the popup](https://developer.chrome.com/docs/extensions/develop/ui/add-popup) as focus leaves. A new creator should choose “keep this beside the page” before they ever learn the term side panel.
2. A [clip appeared complete in preview but arrived truncated](https://github.com/webclipper/web-clipper/issues/1356). A [different tool got different results from two triggers](https://github.com/gildas-lormeau/SingleFile/issues/2078). For Moss, acceptance ends when a user reopens the saved result from a real browser event. A green preview alone proves very little.
3. [Developers waiting on an urgent fix in 2019](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/ZF1WT1CYb3Y/m/zSE8ewb2AwAJ) and [publishers describing similar pressure in 2025](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/3vu1LK0pXpE/m/sJDmYnu4DgAJ) show the cost of discovering a problem after rollout. Preserve a readable previous data format and rehearse recovery before shipping.

## How to read the evidence

This review indexes **100 distinct public pages**. The first set contains 78 GitHub issue openings. The second adds 22 purposefully selected discussions, issue reports and support articles. A thread may contain several voices. Multiple reports may describe one incident. None of these counts measure unique users, severity, market demand or confirmed bugs. Historical reports explain a need even when the product later fixed it.

For the first set I took the first 60 records returned per repository by the GitHub issues endpoint, all states, sorted by creation descending. I excluded pull requests, accounts outside GitHub's User type and records dated on or after 2026-12-31 UTC. I kept up to ten per repository. WXT yielded eight eligible issues on that page. I screened titles and opening descriptions, using excerpts for long reports. I grouped them by user consequence, retaining the links below, including thin reports and feature requests. Some descriptions are in Chinese. No attribution of a profession or skill level to a reporter is needed. The labels identify tasks.

This favors active public projects and people willing to file issues. Dates span different periods by project. It misses private support queues, people who never installed anything and much of the managed-device population. Reports from other browsers inform tests, without establishing a Chrome bug. Browser behavior claims go back to the platform documentation. The proposed Moss checks are our own design decisions. No customer interviews, reproduction of third-party bugs or estimates of adoption were performed here.

## 78 issue openings, grouped by the work interrupted

### web-clipper · 2025-11-19 to 2026-09-16

| Reports | What someone was trying to do | Moss response or test |
| --- | --- | --- |
| [#1356](https://github.com/webclipper/web-clipper/issues/1356) | Save the entire long preview. Only part arrived. | Compare the final item to the submitted text at the size boundary. Reject oversize before writing. |
| [#1369](https://github.com/webclipper/web-clipper/issues/1369) [#1367](https://github.com/webclipper/web-clipper/issues/1367) [#1365](https://github.com/webclipper/web-clipper/issues/1365) | Connect Joplin, Notion or Memos. Connection, authorization and API failures looked alike. | Give separate offline, sign-in and unsupported-version messages. Retain the unsent copy. |
| [#1366](https://github.com/webclipper/web-clipper/issues/1366) | Understand an object conversion error. The report offers little context. | Capture the failed step and version locally. Let the user review a support summary. |
| [#1363](https://github.com/webclipper/web-clipper/issues/1363) | Move configured templates and settings. | Show exactly what a backup carries. Reopen it in a new profile. |
| [#1362](https://github.com/webclipper/web-clipper/issues/1362) [#1361](https://github.com/webclipper/web-clipper/issues/1361) [#1360](https://github.com/webclipper/web-clipper/issues/1360) [#1357](https://github.com/webclipper/web-clipper/issues/1357) | Connect Screvi, self-hosted Docmost, Telegram or a newer Confluence. | Test a file export first. Require a shared interface and an owner before adopting any connector. |

### obsidian-clipper · 2026-12-06 to 2026-12-30

| Reports | What someone was trying to do | Moss response or test |
| --- | --- | --- |
| [#1056](https://github.com/obsidianmd/obsidian-clipper/issues/1056) [#1055](https://github.com/obsidianmd/obsidian-clipper/issues/1055) [#1035](https://github.com/obsidianmd/obsidian-clipper/issues/1035) | Keep video timestamps, whole conversations and diagrams from long documents. | Describe exactly what is captured. Mark selection-only output. Treat full-page capture as separate research. |
| [#1045](https://github.com/obsidianmd/obsidian-clipper/issues/1045) | Retain accented text. | Check exact text after build, backup and restore. |
| [#1050](https://github.com/obsidianmd/obsidian-clipper/issues/1050) [#1044](https://github.com/obsidianmd/obsidian-clipper/issues/1044) [#1040](https://github.com/obsidianmd/obsidian-clipper/issues/1040) | Reach actions across browsers, hidden toolbars and unusual display widths. | Provide a second entry point, reflow tests and a list of tested browser versions. |
| [#1038](https://github.com/obsidianmd/obsidian-clipper/issues/1038) [#1037](https://github.com/obsidianmd/obsidian-clipper/issues/1037) | Submit with keys and change configuration through files or other tools. | Make keyboard operations explicit and round-trip a documented project without browser automation. |
| [#1032](https://github.com/obsidianmd/obsidian-clipper/issues/1032) | Keep a panel usable when a page removes styles. | Exercise hostile page styling and provide a native panel option. |

### SingleFile · 2026-11-26 to 2026-12-29

| Reports | What someone was trying to do | Moss response or test |
| --- | --- | --- |
| [#2113](https://github.com/gildas-lormeau/SingleFile/issues/2113) [#2097](https://github.com/gildas-lormeau/SingleFile/issues/2097) | Save a bounded portion and remove unwanted decoration. | Preview the chosen range and offer Undo before export. |
| [#2112](https://github.com/gildas-lormeau/SingleFile/issues/2112) [#2103](https://github.com/gildas-lormeau/SingleFile/issues/2103) [#2100](https://github.com/gildas-lormeau/SingleFile/issues/2100) [#2085](https://github.com/gildas-lormeau/SingleFile/issues/2085) | Preserve embedded media, code editors, virtualized text and delayed images. | Mark unsupported content and partial results. Never label a visible fragment as a whole document. |
| [#2107](https://github.com/gildas-lormeau/SingleFile/issues/2107) [#2090](https://github.com/gildas-lormeau/SingleFile/issues/2090) | Get the intended filename and finish a blocked download. | Distinguish a suggested filename, download request, cancellation and verified completion. |
| [#2093](https://github.com/gildas-lormeau/SingleFile/issues/2093) | Understand why container access was required. | Trace each required or optional permission to the part using it. |
| [#2078](https://github.com/gildas-lormeau/SingleFile/issues/2078) | Get the same output from shortcut and button on a dynamic page. | Compare the real event paths with active and background tabs. |

### automa · 2026-08-11 to 2026-12-23

| Reports | What someone was trying to do | Moss response or test |
| --- | --- | --- |
| [#2179](https://github.com/AutomaApp/automa/issues/2179) [#2178](https://github.com/AutomaApp/automa/issues/2178) [#2177](https://github.com/AutomaApp/automa/issues/2177) | Continue a spreadsheet workflow during a service failure. Likely overlapping reports. | Simulate an unavailable service. Keep local editing, export and cancel available. |
| [#2176](https://github.com/AutomaApp/automa/issues/2176) [#2175](https://github.com/AutomaApp/automa/issues/2175) | Finish sign-in or initialize the extension on a different browser. | Bound retries and preserve progress. Identify which connection or platform failed. |
| [#2174](https://github.com/AutomaApp/automa/issues/2174) | Keep triggers after restart and update. | Cold-start a real menu twice and verify one action each time. |
| [#2171](https://github.com/AutomaApp/automa/issues/2171) | Identify the failing step after a long loop. | Retain a bounded, redacted event history with step IDs and a dropped-event count. |
| [#2170](https://github.com/AutomaApp/automa/issues/2170) | Keep paragraph breaks in a draft. | Include newlines in every text round-trip fixture. |
| [#2163](https://github.com/AutomaApp/automa/issues/2163) [#2161](https://github.com/AutomaApp/automa/issues/2161) | Find working introductory documentation and update a packaged workflow. | Ship the first example offline. Rebuild an existing workflow after changing one step. |

### violentmonkey · 2026-12-15 to 2026-12-30

| Reports | What someone was trying to do | Moss response or test |
| --- | --- | --- |
| [#2814](https://github.com/violentmonkey/violentmonkey/issues/2814) [#2804](https://github.com/violentmonkey/violentmonkey/issues/2804) | Know which build to install and whether disabling a script took effect. | Separate installed, enabled, matched, running and reload-needed states. |
| [#2800](https://github.com/violentmonkey/violentmonkey/issues/2800) [#2799](https://github.com/violentmonkey/violentmonkey/issues/2799) | Keep deleted scripts deleted and omit private test scripts from exports. | Show a selective backup preview. Test a restore conflict with a newer deletion. |
| [#2797](https://github.com/violentmonkey/violentmonkey/issues/2797) [#2783](https://github.com/violentmonkey/violentmonkey/issues/2783) [#2782](https://github.com/violentmonkey/violentmonkey/issues/2782) | Keep place, dismiss tooltips and return to the intended item during updates or repeated imports. | Anchor focus by item ID while sorting, saving and replacing an item. |
| [#2795](https://github.com/violentmonkey/violentmonkey/issues/2795) [#2790](https://github.com/violentmonkey/violentmonkey/issues/2790) | Make a value edit stick, including after browser Back. | Verify the first write after history restoration and the actual value after a replace. |
| [#2784](https://github.com/violentmonkey/violentmonkey/issues/2784) | Reduce potential rendering work with many icons. This is a performance hypothesis. | Measure 100 scripts with repeated sorting before optimizing. |

### darkreader · 2026-12-21 to 2026-12-29

| Reports | What someone was trying to do | Moss response or test |
| --- | --- | --- |
| [#16452](https://github.com/darkreader/darkreader/issues/16452) [#16433](https://github.com/darkreader/darkreader/issues/16433) | Understand a surprising theme decision or residual effects while disabled. | Explain current site state and test cleanup after pause. |
| [#16424](https://github.com/darkreader/darkreader/issues/16424) [#16422](https://github.com/darkreader/darkreader/issues/16422) [#16421](https://github.com/darkreader/darkreader/issues/16421) [#16420](https://github.com/darkreader/darkreader/issues/16420) | Keep logos, booking controls, cart and product views readable. | Use synthetic pages with forms and product images. Verify application controls remain reachable. |
| [#16419](https://github.com/darkreader/darkreader/issues/16419) [#16418](https://github.com/darkreader/darkreader/issues/16418) [#16416](https://github.com/darkreader/darkreader/issues/16416) [#16415](https://github.com/darkreader/darkreader/issues/16415) | Read maps, message frames, reply lines and search controls. | Test embedded surfaces, thin boundaries, icons and high contrast. Keep a per-site escape route. |

### plasmo · 2026-01-16 to 2026-11-28

| Reports | What someone was trying to do | Moss response or test |
| --- | --- | --- |
| [#1363](https://github.com/PlasmoHQ/plasmo/issues/1363) [#1342](https://github.com/PlasmoHQ/plasmo/issues/1342) [#1341](https://github.com/PlasmoHQ/plasmo/issues/1341) | Keep extension communication working across host events and Chrome changes. | Exercise unexpected messages and reconnects. Return a visible, bounded error on failure. |
| [#1362](https://github.com/PlasmoHQ/plasmo/issues/1362) [#1361](https://github.com/PlasmoHQ/plasmo/issues/1361) [#1360](https://github.com/PlasmoHQ/plasmo/issues/1360) | Preserve valid versions, CSS escapes and emoji through compilation. | Test the produced files in the browser, including non-BMP characters. |
| [#1357](https://github.com/PlasmoHQ/plasmo/issues/1357) [#1356](https://github.com/PlasmoHQ/plasmo/issues/1356) [#1345](https://github.com/PlasmoHQ/plasmo/issues/1345) | Know who maintains the framework and how dependency fixes will ship. | Record shipped dependencies separately from build tools, name an owner and demonstrate a rebuild. |
| [#1343](https://github.com/PlasmoHQ/plasmo/issues/1343) | Avoid an injected element covering other controls. | Test a page dialog and a second overlay. Default to a browser-owned surface for persistent work. |

### wxt · 2026-12-16 to 2026-12-27

| Reports | What someone was trying to do | Moss response or test |
| --- | --- | --- |
| [#2894](https://github.com/wxt-dev/wxt/issues/2894) [#2888](https://github.com/wxt-dev/wxt/issues/2888) | Rely on deletion semantics and valid generated manifests. | Check removal after storage reload and validate the final artifact for every entry path. |
| [#2891](https://github.com/wxt-dev/wxt/issues/2891) [#2857](https://github.com/wxt-dev/wxt/issues/2857) | Release removed UI and preserve intended CSS. | Mount and remove the same control 100 times. Test comments and style isolation. |
| [#2862](https://github.com/wxt-dev/wxt/issues/2862) [#2860](https://github.com/wxt-dev/wxt/issues/2860) | Find effective configuration and see tool warnings. | Show the source of each value and surface build warnings in the same location as the failed step. |
| [#2847](https://github.com/wxt-dev/wxt/issues/2847) [#2845](https://github.com/wxt-dev/wxt/issues/2845) | Trust comparisons and find the promised AI tooling in a release. | Date comparisons and smoke-test the downloaded artifact against the instructions, offline. |

## 22 additional perspectives

These sources were selected to look beyond the eight issue queues, including counterexamples where the person succeeded. They describe user expectations and historical events. Product rules may have changed since the original post.

| ID and source | Friction or success | What to do in Moss |
| --- | --- | --- |
| P01 [Beginner recovering a discontinued tool](https://www.reddit.com/r/learnprogramming/comments/lqpfxw/) | Having the code left uncertainty about installing privately. | Show the folder and expected result. Distinguish personal use from distribution. |
| P02 [Non-programmer building with ChatGPT](https://www.reddit.com/r/ChatGPT/comments/1854zs4/) | The creator got a working result, then iterated through an error and refinements. | Preserve the successful version, let people compare one action and run it without a connected model. |
| P03 [Popup during setup](https://stackoverflow.com/questions/4146930/how-to-keep-google-chrome-extension-popup-open) | Opening a different window interrupted setup. | Keep setup in a full page. |
| P04 [Popup while using a site](https://www.reddit.com/r/chrome_extensions/comments/1poeuve/) | A web developer expected an extension to remain open. | Demonstrate focus loss and offer a panel. |
| P05 [Tampermonkey stopped working](https://github.com/Tampermonkey/tampermonkey/issues/2844) | A reporter tried reinstalling to recover. | Check each prerequisite and explain the next useful step before suggesting any destructive fix. |
| P06 [Addy.io permission change](https://www.reddit.com/r/addy_io/comments/1r3w1oz/) | A user wondered whether an update could still be trusted. | Compare access between builds. Link the change to a visible feature. |
| P07 [OneTab update and missing tabs](https://www.reddit.com/r/OneTab/comments/1ra7f41/lost_all_tabs_in_an_update/) | A recent backup still left a gap. | Show backup age and check recovery before migration. |
| P08 [Moving extension settings](https://www.reddit.com/r/chrome/comments/10jtsmh/) | Reinstalling extensions on another machine did not restore every preference. | Offer independent project and data backups with a contents preview. |
| P09 [Keyboard selection interrupted](https://www.reddit.com/r/chrome/comments/10ngmno/) | An extension shortcut interfered with editing. | Require an explicit shortcut choice and keep another route available. |
| P10 [Bitwarden first-run focus](https://github.com/bitwarden/clients/issues/12529) | Keyboard and assistive technology reached the page behind a dialog. | Test entry, containment, Escape and focus return in Studio and generated UI. |
| P11 [WXT development reload](https://github.com/wxt-dev/wxt/issues/975) | Some projects benefit from immediate refresh. Others can lose form state. | Give control over affected tabs, keep a stale indicator and use a test profile for automation. |
| P12 [Content script invalidated on update](https://stackoverflow.com/questions/74310085/no-published-solution-seems-to-fix-uncaught-error-extension-context-invalidate) | A developer suspected duplicate injection while debugging. | Test one mounted view and one response after refresh. |
| P13 [Cleanup across updates](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/2XCQ2C75oto) | A developer struggled to know what the browser cleans up. | Define cleanup for each part. Surface stale state when it cannot be removed safely. |
| P14 [Store rejection report](https://www.reddit.com/r/chrome_extensions/comments/1q7djyu) | A web library introduced a packaging concern. | Inspect final files for remote code indicators and flag uncertainties for human review. |
| P15 [Paid extension discussion](https://www.reddit.com/r/chrome_extensions/comments/1x4ydox/has_anyone_actually_successfully_monetised_their/) | Makers questioned demand and willingness to pay. | Test repeat use and willingness to maintain a project before building billing infrastructure. |
| P16 [School rollout waiting on a fix](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/ZF1WT1CYb3Y/m/zSE8ewb2AwAJ) | A delayed change affected a time-sensitive rollout. | Provide a test cohort checklist and a documented manual fallback. |
| P17 [Publishers waiting on fixes](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/3vu1LK0pXpE/m/sJDmYnu4DgAJ) | Teams needed to explain uncertain delivery to customers. | Separate built, submitted, approved and observed versions. Give support a version-specific recovery note. |
| P18 [Support identity and publisher access](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/-gCgxhjy5b4) | An author wanted to respond as the organization. | Document role ownership and verify successor access against current publisher settings. |
| P19 [Internal tool distribution](https://www.reddit.com/r/chrome_extensions/comments/1jg0ei0/) | An experienced JS author was unsure how to deliver a company customization. | Give the admin a reviewable package and the author an appropriate distribution checklist. |
| P20 [IT extension review](https://www.reddit.com/r/sysadmin/comments/1m0kj7c/) | Business teams need browser tools while reviewers question broad access. | Show required, optional and added access with evidence. Keep review outside the builder. |
| P21 [Managed optional versus forced installs](https://www.reddit.com/r/Intune/comments/187xlao/) | Intended user choice differed from behavior on devices. | Record intended policy and observed browser behavior separately. Treat unknowns as unknown. |
| P22 [UiPath support article on browser update and policy interaction](https://forum.uipath.com/t/uipath-browser-automation-fails-after-chrome-155-or-edge-155-update-when-screenshot-or-extension-host-blocking-policies-are-enabled/5786761?tl=tr_TR) | Automation could stop after a browser change while the workflow stayed the same. | Rehearse a denied capability, offer a safe manual path and send a redacted report only at the user's request. |

## What this research cannot decide

- Would a hobbyist rather start from a working job, pick a familiar surface, or modify an existing script? Compare all three with identical tasks and record wrong turns.
- Would an IT reviewer accept the generated extension while disallowing the full manager? Give a reviewer each manifest separately. Record missing evidence, rejection reasons and time, including decisions against Moss.
- Will people maintain something they generated after a week? Ask them to change it without the original prompt or author. Observe whether they start over.
- Can a second tool use the same compiler without importing Studio? Ask an outside developer to integrate the smallest useful operation before committing to a public interface.

For the next review, sample closed and open issues separately, include positive experiences and recruit creators who abandoned setup. Keep date, platform, task, failure, recovery and a link or consented anonymized note. Group repeated incidents. Record evidence that would reverse a design decision. Do not collect page contents, customer data or raw logs by default.

## Follow-up — What do people want before they think about building?

After the initial 100 pages, I looked for requests phrased in everyday language about study, reading and repetitive work. These eight additional discussions help choose recruitment and prototype tasks. They are a targeted set, separate from the issue counts. A person asking for help may know how to code. Their stated goal is the evidence.

| ID and starting point | Desired change | Constraint or counterexample |
| --- | --- | --- |
| N01 [Studying from articles and videos](https://www.reddit.com/r/chrome_extensions/comments/1wezp1t/is_there_an_extension_that_lets_you_hide_random/) | Remove recommendations or promos across visits. | People in the thread suggest existing element pickers. The question alone does not establish a gap. |
| N02 [Watching a lecture](https://www.reddit.com/r/GetStudying/comments/1k2r376/) | Finish a lesson without being drawn into the feed. | Some people prefer changes of habit or an existing specialist extension. |
| N03 [Reading the same news site](https://www.reddit.com/r/chrome_extensions/comments/1f3iu3j/) | Omit one recurring section on future visits. | The author can name a page element. Test the same task with someone who cannot. |
| N04 [A customization vanished after refresh](https://www.reddit.com/r/uBlockOrigin/comments/1ngbsim/) | Understand the difference between temporary and persistent removal. | Site-specific right-click menus can obscure the route. Provide toolbar entry and explicit duration. |
| N05 [Keep messages and calls](https://www.reddit.com/r/digitalminimalism/comments/1yxaevn/looking_for_a_way_to_only_use_instagram_for/) | Preserve one useful activity while avoiding the rest. | Mobile app requests only inform the goal. A Chromium extension cannot change the native app. |
| N06 [Get straight to a recipe](https://www.reddit.com/r/complaints/comments/1pzw6lc/) | Reach the useful section sooner. | A site's own jump link may already be the fastest option. |
| N07 [University notes from PDFs](https://www.reddit.com/r/techadvice/comments/1yvrus5/copying_from_pdfs_creates_weird_line_breaks/) | Join wrapped lines without retyping. | Plain-text paste may retain line breaks. A pasted excerpt is sufficient to test this without access to the page or clipboard history. |
| N08 [Refreshing a work list](https://www.reddit.com/r/firefox/comments/18h7ag9/) | Avoid a repeated manual step. | The poster reports finding an existing add-on. Investigate the workflow before offering broader automation. |

### Alternatives to include in the comparison

[Unhook](https://unhook.app/) already targets unwanted YouTube distractions. [Stylebot](https://stylebot.dev/) offers visual page changes. [Zapit](https://chromewebstore.google.com/detail/zapit-click-to-remove-ele/ojgbipkkmfaiafopdfopmkjpeppdpkec) advertises remembered removals, undo and import/export. These are published product descriptions. No comparative usability measurements have been made. The strongest reason to test Moss is whether a person can keep a useful part of a site, recover when it changes and adapt the same adjustment elsewhere without learning code.
