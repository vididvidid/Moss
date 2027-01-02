# When something goes wrong

## Repair in four steps

For the person who uses Moss. Nobody has to send a page, an address or a text from it.

1. **Stop it.** Open the toolbar icon, choose the extension and press its switch. What Moss can take back goes at once, and what was typed stays. When Moss says it has to reload, save your text first.
2. **Look.** The website is as it was? Then only that extension is the cause. Otherwise reload the website once.
3. **Go back.** In Studio choose **•••**, **Earlier versions**. The last one that ran without errors is at the top. What it replaces becomes an earlier version, so this can be undone.
4. **Tell.** Say the Moss version, the browser version, what you pressed and what you saw: "gone", "came back", "wrong part", "nothing". Leave out the address and words of the page.

| Copy | Survives an update | Survives removing Moss |
| --- | --- | --- |
| Earlier versions (20) and the last one that worked | yes | **no** |
| Safety copies (one a day) | yes | **no** |
| A backup you downloaded | yes | yes |
| An exported extension | yes | yes |

## Tried on harmless pages

2 January 2027, Chrome for Testing 151 on Linux, made-up pages. The times are from a test, not from
a person.

| Exercise | What happened | Left behind | Check |
| --- | --- | --- | --- |
| Say no to Chrome | Nothing saved; a second try was possible | nothing | `reading-smoke` |
| A page that is not supported | No change, and "no plain article" | nothing | `reading-smoke` |
| The layout changes, a name is used twice or for something else | The part is shown again | nothing | `targets-smoke` |
| Stop with text typed in a form, keyboard only | Back in 23 to 265 ms, text kept, another extension stayed on | nothing | `targets-smoke` |
| Pause a saved rule in Personal | Back in about 27 ms | the rule, paused | `reading-smoke` |

The guide above comes from one real finding: a saved Hide rule hid another part after the page
changed. A second person who follows it: **pending**. Who answers support, and the stand-in: **pending**.

## A bad update of an example

Rehearse it with the made-up records in `tests/examples.test.js`.

1. **It wants more.** `review.json` lists `new_access`, and the decision is open again. Nobody's earlier yes counts.
2. **Say no.** Doing nothing is enough. Extensions added from a link update by themselves, but not when the new version wants more access: then Moss keeps the one you have until you say yes.
3. **Go back.** **Earlier versions**, as above.
4. **Take it back.** Remove the record. Discover then no longer shows it. Copies are off by default, belong to the people who made them and get no updates.
5. **Disagree.** The author gets the reason and can answer once. See [looking after examples](maintenance.md).
6. **Retire.** Say so where it was offered, with a date and what to use instead.

An extension that somebody exported or downloaded cannot be called back: it has no connection to
Moss, and Moss does not know who has it. All one can do is say publicly what to remove.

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
