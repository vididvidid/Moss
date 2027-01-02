# Extension task template

Use this template to scope a change you will implement yourself or hand to a coding assistant. Keep each answer as short as the task allows.

| Field | What to specify |
| --- | --- |
| Behavior | The trigger, expected result, and any failure the user can recover from |
| Targets | Sites and URL patterns, plus a local fixture when possible |
| Entry points | Page script, toolbar popup, options, background event, or other required surface |
| UI | Shared Moss components needed and the controls a user interacts with |
| Browser access | Chrome APIs, host access, and when to ask for optional permission |
| Data | What is stored or transmitted, where it goes, and how the user can remove it |
| Deliverables | Script, unpacked extension, ZIP, or a combination |
| Acceptance | Steps and expected outcomes for an ordinary interaction and any important failure path |

## An example that others start from

An example needs a record next to it, `example.json`. Moss does not list one with a gap
([the check](../src/lib/example_record.js)).

| Field | What to write |
| --- | --- |
| `name`, `purpose`, `action` | What it is for and the one thing it does |
| `author`, `license` | Who made it and what others may do with it. No license, no listing |
| `scope` | Every match pattern. Named websites only |
| `code`, `sha256` | The file, and the SHA-256 of exactly that file |
| `fixture` | How to try it without a real website |
| `adjust` | The one thing meant to be changed in a copy |
| `restore` | How to undo it |
| `release` | The Moss version it was tried with |
| `limits` | What it does not do |
| `maintainer`, `review_by` | Who answers for it, and when somebody has to look again |
| `review` | `null` until somebody independent has looked: then `by`, `date` and the `sha256` they saw |

Changing the code, the websites or passing `review_by` ends the review. The three records in
`examples/` have no review and no named maintainer yet, so Discover shows none of them.

For handoff, include the input files, the build commands that actually ran, the manifest and permission changes, and the browser steps completed. Record any steps that still need a browser or external service.
