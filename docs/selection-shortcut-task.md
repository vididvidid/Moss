# Add a shortcut to save the current selection

| Field | Requirement |
| --- | --- |
| Behavior | Press Ctrl+Shift+Y on Linux or Windows, or Command+Shift+Y on macOS, to save the current selection once. |
| Targets | Use the collector fixture at `http://127.0.0.1:8765/smoke.html`. |
| Entry points | An MV3 command and the existing worker save handler. |
| UI | Use the existing popup and side panel to confirm the saved entry. |
| Browser access | Add `activeTab` and `scripting` for the user-invoked command. Add no persistent host access. |
| Data | Use the existing local storage format and entry limit. |
| Deliverables | Collector project changes, a manifest and permission diff, and browser results. |
| Acceptance | Select “Text <with> HTML characters” and invoke the shortcut. Expect one new entry with its own ID and the original text. Clear the selection and invoke again. Expect the same list and IDs. |

Verify the context menu still works and compare build reports before and after
with `node tools/moss.js diff before.json after.json`. Record Node checks and
browser checks separately.

## Implementation and review

The shortcut was implemented in commit `92ead77`. Comparing reports from
its parent and the completed commit added `activeTab` and `scripting` and
produced no changes to persistent host access. Node project checks, repository
tests, and syntax checks passed. The Chromium 151 shortcut check saved a
literal selected string once and kept the same entry IDs when invoked on
an empty selection. The context menu continued to save selections.
