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

## Redacted handoff

| Incident | What support can use | Recovery to verify |
| --- | --- | --- |
| Launcher grant declined | The diagnostics download reports `last_launcher_issue: permission_declined`. | The script stays off. A later attempt can request access again. |
| Launcher command on a stale tab | The diagnostics download reports `last_launcher_issue: stale_tab`. | Reopen the launcher on the current page. The stale command had no effect. |
| Local translation failure | Record the failed action and whether retry succeeded. Use “synthetic provider failure” as the incident label. | The request ends, Cancel becomes unavailable, and retry returns the local result. |

Chrome reproduced both launcher incidents and downloaded diagnostics after
each. The report contained only the issue code, versions, booleans and
counts. The permission prompt response was simulated in this run.

## Simulate a translation failure

Build and load the [local translation demo](../../examples/pilots/README.md) in a
disposable offline profile. Open its popup page DevTools and enter the
following in the popup's console. It makes the fixture's next 400 ms
provider timer throw once.

```js
const schedule = window.setTimeout;
window.setTimeout = function (callback, delay, ...args) {
    if (delay === 400) {
        window.setTimeout = schedule;
        throw new Error('Synthetic provider failure');
    }
    return schedule(callback, delay, ...args);
};
```

Activate Translate. Verify that the failure appears and Cancel is disabled.
Keep the default phrase and retry. Chrome verified that the retry returned
“Hola” and that the popup initiated zero requests during the exercise.
Independent support review remains pending.
