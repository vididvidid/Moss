# Synthetic incident reproduction

Use a disposable profile and the local fixtures. Record the Moss release,
browser version, action, last completed step and observed outcome. The
diagnostics download in Settings contains counts and browser status. Keep
page contents, URLs, selections and raw exception messages out of the report.

| Incident | Reproduction | Expected result |
| --- | --- | --- |
| Permission refused | Choose the stories section in the article fixture, request persistence and deny Chrome's prompt. | Reload restores the section and the site has no saved rule. |
| Stale tab | Choose a section, then navigate to another document before confirming the pending change. | Moss asks for a new selection. No rule attaches to the replacement document. |
| Provider failed | Use the local provider demo with an unsupported word, then cancel a second request. | The demo suggests supported words. Cancellation leaves no later result and sends no request. |

The support reviewer should reproduce the three outcomes independently and
record which step was unclear. The local test run verified permission refusal
and provider cancellation. Independent review is pending.
