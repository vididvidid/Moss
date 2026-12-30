# Selection collector

From the Moss checkout, build the [project](moss.json).

```sh
node tools/moss.js check examples/selection-collector/moss.json
node tools/moss.js build examples/selection-collector/moss.json --out ../collector
```

Load the output with **Load unpacked** in Chromium. Serve the local fixture
with `python3 -m http.server 8765 --bind 127.0.0.1 --directory examples/selection-collector`
and open `http://127.0.0.1:8765/smoke.html`.

1. Right-click an empty area and check that **Save selection** is absent.
2. Select the sample text, right-click it, and choose **Save selection** twice.
3. Open the extension popup. Check both entries show the angle brackets
   literally. Delete one entry, close and reopen the popup, and check exactly
   one remains.
4. In extension options, set the maximum to two. Save three different
   selections and check that only the two latest remain.
5. Stop the worker using `chrome://serviceworker-internals/`. Save another
   selection. Check that it appears once and the two-entry limit still applies.
6. Reload the unpacked extension and reopen the popup. Confirm its entries
   and configured limit persist.

The project uses `contextMenus` and `storage`. Entries stay in browser-local
storage and can be removed from the popup.

The default keyboard shortcut is **Ctrl+Shift+Y** or **Command+Shift+Y** on
macOS. Chromium can reassign it in `chrome://extensions/shortcuts`. It uses
`activeTab` and `scripting` to read the current selection after you press the
shortcut. No entry is created for an empty selection.

The collector also appears in Chromium’s side panel menu. Open it, save an
entry using the context menu, and verify the side panel updates. Close and
reopen it to check that it reads the stored list.

Use **Download JSON** in the popup or side panel to export the saved entries.
Moss asks for optional `downloads` access when you use this action. Declining
leaves the saved entries available. Grant access on a later attempt to save a
JSON file with the entries’ IDs and text.
