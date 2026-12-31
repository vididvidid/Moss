# Classic launcher baseline

Chrome for Testing 159 on Linux, with a disposable profile and local page fixtures.
The list was opened as an extension page at 360 × 600 pixels. Each measurement
runs from navigation to locating the last named tool, or the switch for an
empty library. The fixture command marks a synthetic article. Pause and resume
used the no-reload preference.

| Tools | Automated time | Result |
| --- | --- | --- |
| [0](list-0.png) | 83 ms | Pause and resume |
| [2](list-2.png) | 92 ms | Command, pause and resume |
| [9](list-9.png) | 89 ms | Command, pause and resume |
| [20](list-20.png) | 89 ms | Command, pause and resume |
| [100](list-100.png) | 117 ms | Command, pause and resume |

All scripted checks passed. The human comparison still needs participants.

A separate Chrome run measured each operation after opening the list. Locate
measures the time to find the final exact label and scroll it into view.
Command measures a pointer click through the fixture's first observed
update. Pause measures a pointer click through the visible banner and
stored off state. Browser scheduling and automation delays are included.

| Tools | Locate | Command | Pause | Scripted failures |
| --- | --- | --- | --- | --- |
| 0 | — | — | 59 ms | 0 |
| 2 | 60 ms | 2031 ms | 1798 ms | 0 |
| 9 | 48 ms | 1053 ms | 2020 ms | 0 |
| 20 | 47 ms | 2065 ms | 1771 ms | 0 |
| 100 | 60 ms | 2063 ms | 1717 ms | 0 |

Each populated trial found exactly one target and observed one command
effect. Each trial paused and resumed successfully. These measurements
describe one automation run. Participant time, wrong choices and assistance
are measured by the separate L10 comparison.

The grid retained its remaining favorite after a restart and a script
removal. A restricted tab showed the favorite as unavailable. Back cancelled
a pin replacement, and unpinning kept the script installed. Keyboard paging
and search worked in a 320 px RTL viewport with forced colors.

Opening a command card left the fixture untouched. A stale tab rejected the
command. The confirmed command modified the synthetic page once. A simulated
permission refusal kept the disabled tool off. The human comparison remains open.

Chrome at 200% zoom retained the complete name of a truncated tool in
its accessibility tree. The check used the keyboard, RTL and forced colors.
Orca 46.1 announced the main content, the extensions group and the Focus
button in the 20-tool grid. See the [screen-reader notes](../screen-reader.md).

In a 320 px dark RTL extension page, mouse clicks opened the library, selected
a search result and returned to the results with the query intact. The result
had no icon image and displayed its first-letter fallback. The page fit the
viewport without horizontal scrolling. Search text was entered by the browser
harness.

The same narrow layout accepted pointer clicks to unpin a favorite and add
it back. With the dock full, Back cancelled a replacement and left the
candidate unpinned. Selecting a replacement in the next attempt kept all
three slots filled and updated the stored favorites.

Pointer clicks also paged forward and back through search results. Cancelling
Resume kept Moss paused. Confirming Resume without reloading kept an unsaved
fixture field intact. On the extension page, Create → Hide something explained
that the action needs a website, and Back returned to the Create choices.
The native popup fixture separately installs that recipe on a fixture site.

In the native toolbar popup, Chrome's pointer input passed paging, favorite
replacement, opening and closing tool cards, pause and resume, and creating
and turning on the Hide comments starter. The fixture verified that comments
were hidden after reload and article content remained visible. Search text was
set by the harness. Two consecutive runs passed with Chrome for Testing 159.

At native Chrome 200% zoom, the extension page had a 320 CSS pixel viewport
with forced colors and RTL active. Header, navigation and visible content
controls fit horizontally on On this site, All extensions and Create. Tab
reached Search extensions, and typing a query brought up the matching tool.

Cancelling or completing a global pause or resume now returns focus to the
header control. The browser smoke checked both paths. In a separate narrow
forced-colors keyboard run, Orca announced Search extensions, Pause all,
the confirmation button, Resume all and “All Moss scripts are paused”.
The arrow key changed pages in Chrome, but the speech log did not include
the new page number.

After the pager gained a persistent status region, Orca announced “Page 2 of
3” in the same arrow-key test. It also read the focused page button in this
run. The automated pointer smoke asserts the status text after changing
search-result pages.

The L09 follow-up reran the Chrome pointer checks against the current build.
They covered returning from a tool card, cancelling favorite replacement,
unpinning, an empty search and a matching search, installing Larger article
text, and opening Studio from Save something and Automate a task. The
command fixture verified that inspection had no side effect, a stale tab
rejected the command, a simulated permission refusal kept the script off,
and the confirmed command updated the fixture once. The native popup smoke
covers Hide something and global pause and resume. These checks used
synthetic scripts and pages. The independent mouse-only comparison is L10.

The rollback rehearsal paused Moss in the grid, switched the preference to
Classic list, and verified that Chrome pointed the toolbar to the list. The
list opened with Moss still paused and resumed it without reloading. Scripts,
favorites and an unsaved fixture field survived. This rehearses the rollback
for E05. The default switch remains gated on the independent comparison.

## Set up the L10 sessions

Create a fresh disposable Chrome profile for each layout trial. Load the same
Moss revision, allow user scripts, and import [the study library](study-library.json)
under Settings → Backup. The backup adds exactly 20 enabled tools that match
only the local study path. Select Classic list or Grid and favorites under
Settings → Popup → Toolbar layout according to the assigned order.

From this directory, serve [the study page](launcher-study.html) with
`python3 -m http.server 8765 --bind 127.0.0.1`. Visit
`http://127.0.0.1:8765/launcher-study.html` and open Moss from the toolbar.
Use Article word counter and Passage word counter as paired retrieval targets.
The former is earlier in the initial library order. Swap targets and layout
order across participants to distribute that advantage. Both offer a command that
writes “12 words” to the page. The other items provide realistic navigation
choices. Reload between command trials to clear the result.

Record retrieval, command and pause timing in both layouts. Record pinning
and reopening where those controls are available. Use the
[pilot record](../pilot-record.md) and the allocation and gates in
[Plan02](../../../plan02.md). Keep participant feedback out of the fixture.

Chrome verified the normal backup import and ran both word count commands
successfully in both launcher layouts using separate disposable profiles.
