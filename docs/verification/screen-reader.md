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
