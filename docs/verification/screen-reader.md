# Orca checks for the launcher and Studio

Orca 46.1 ran inside Xvfb with a separate D-Bus session and Chrome for Testing
159. Ubuntu packages were extracted into a temporary directory and loaded
from there. The run used Orca's speech output log. Audible playback and
braille were outside the test setup.

The grid opened with 20 synthetic tools. Orca announced the main content,
the extensions group and “Focus push button”. Keyboard paging, search and
Escape passed in a 320 px RTL viewport with forced colors.

All ten Studio starters opened offline at 200% zoom in a 320 CSS pixel
viewport with RTL and forced colors. Each displayed preview controls and
fit the viewport. The Orca log included “Search starters entry”,
“Count words push button”, “Clean text push button” and “Run scheduled task
now push button”. Some preview actions did not produce a distinct
announcement in this run. The full audit still needs keyboard navigation
through each starter with speech output observed at every action.

A follow-up moved focus from starter search to each enabled preview action
and checked delayed Orca output. The log announced Run, Count words, Show
saved selections, Clean text, Join lines, Save preference and Run scheduled
task now. The menu and new-tab previews announced Count words. Orca also
read the recorder's installation guidance. Its preview controls are disabled,
so the Studio hint now directs users to the installed extension for recording.
This check exercised focused action names. End-to-end keyboard and speech
testing for the installed recorder and the standalone pilot packages remains open.

## Standalone pilot controls

The tab session, focus page, monitor, translation demo and cleanup preview
each fit the 320 CSS pixel viewport at 200% zoom with RTL and forced colors.
The audit loaded each unpacked extension in a separate disposable profile,
then focused its enabled controls and captured Orca's speech output. Orca
read labels including Save open tabs, Finish task, Restore my previous new tab,
English phrase, Translate, Age and Preview cleanup. Some controls were read
during the initial page announcement or in the next focus sample, so these log
samples establish label exposure. They leave activation, resulting status
announcements and conditional controls to be checked in a keyboard-only run.

The next keyboard run saved and finished a focus task, then cancelled and
retried an offline translation. Both actions returned focus to a usable
control. Orca announced “Task finished” and “Hola”. Chrome showed “Task
saved” and “Cancelled”, but those strings did not appear in the matching
speech log. The remaining pilot actions still need an activation and
status pass.

Another keyboard run exercised tab save and restore, the monitor's offline
error, and cleanup preview and confirmation. Orca announced both tab counts,
the retry message, and both cleanup counts. Cleanup now moves focus to
Preview cleanup before disabling the removal button. The test confirmed that
focus after removal in Chrome. Confirmation was accepted by the browser
test harness.

The packaged recorder was also exercised with Orca. The browser harness
focused controls inside the closed shadow root and activated them with Enter.
Escape stopped recording and playback. The same fixture replayed a recorded
pointer click after reload. Orca announced recording and playback instructions,
the viewport mismatch, a timed-out wait, cancellation and the unsupported
target error. This verifies keyboard activation and feedback for the fixture.
It leaves keyboard discovery of every control and participant testing open.

In a separate Chrome run, sequential Tab presses reached Record, Add pause,
Wait for page, Move up, Remove, Undo step edit, Play and Wait for URL change.
Enter activated each control and Escape stopped recording and playback.
The fixture reads focus inside the closed shadow root to assert the focused
label. The run verified Chrome keyboard navigation for these controls.

The same Tab-based fixture passed with Orca enabled. The speech log included
the panel toggle, playback instructions, the timed-out wait and “Playback
stopped”. The rapid Tab sequence did not yield a separate speech sample for
every control.

## Keyboard activation in the offline Studio catalog

The ten-starter fixture passed with Orca enabled at native Chrome 200% zoom,
320 CSS pixels, forced colors and RTL. The nine enabled preview actions were
reached with Tab and run with Enter. The speech log included “Show saved
selections”, “No saved selections”, the text result “Sample text”, “2 words”
and “Scheduled check completed”. The fixture verified visible results for all
nine actions. The log did not contain a distinct result announcement for
every starter, so individual speech coverage remains open.

A follow-up allowed half a second between Tab presses and 1.2 seconds after
each activation. Orca logged all nine results in order. It read the blank
starter's unique sample, the popup count, the empty collector, both text-tool
samples, the selection-menu count, “Saved Compact”, the new-tab count and
“Scheduled check completed”. The shared action control now keeps focus during
execution, and the browser fixture asserts focus after the result appears.

A paced follow-up on the unpacked focus and translation pilots left 1.3
seconds between the first feedback message and the next action. Orca logged
“Task saved.”, “Task finished.”, “Cancelled”, “Translating…” and “Hola”.
The run confirmed that focus returned to the task field after finishing and
to Translate after cancellation. Translation ran with Chrome offline.
