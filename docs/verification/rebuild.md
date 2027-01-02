# Candidate from two new folders

2 January 2027, working copy of 0.2.4 with changes that are not released. Node 20.17.0, Chrome for
Testing 151.0.7922.34, Linux. This is a check of a candidate, not a release.

Two packages were made in two new folders. Both hold the same 232 files with the same content. The
zips themselves differ, because a zip keeps the time it was made. The manifest asks for the same
access as [recorded](distribution.md#what-each-permission-is-for).

| Route | Check | Result |
| --- | --- | --- |
| Code and package | `npm test`, `npm run check` | passed, 238 tests |
| Hide stays on its part, in Moss and exported; stop with the keyboard | `targets-smoke` | passed |
| First creation: make, adjust, compare, other layouts | `reading-smoke` | passed |
| Personal: look, no, yes, adjust, pause, restart, forget | `reading-smoke` | passed |
| Website: compare, review, widths, phone, the real file | `site-smoke` | passed |
| Without the debugger, there and back | `access-smoke` | passed |
| Update that keeps everything | `platform-smoke` | passed |
| Userscripts | `userscript-smoke` | passed |
| Recorder in a lower window | `browser-smoke`, `visual_automation` | passed after a repair of the check |

What failed on the way:

- The recorder check measured the page while Chrome's debugging bar was still there. The bar takes
  56 pixels and goes away after about five seconds, and then Moss rightly refused to play. The check
  now waits for it, and also checks that refusal.
- An automatic update could add websites or access without a question. Now it waits for a yes.
- Remembering the last working version broke the side panel's "it works" message in an earlier state
  of this copy. The side panel checks found it. It is repaired and has a check of its own.
- With five to seven browsers at the same time, two checks ran out of time once: the Studio catalog
  (a toast within five seconds) and YouTube Notes (the switch). Both passed when repeated with less
  at the same time.
- The old script that shows the wrong targets (`replay-targets.mjs`, outside this repository) expects
  the old choices and cannot finish any more. `targets-smoke` takes its place.

Going back to an older package was tried with the test copy only, not with a published release.

# Reproducible collector build

The two independent local checkouts used commit `d831b1d` and Node 20.17.0.
Both used the repository's built-in modules and the selection collector example.
The build directory, review files and normalized ZIP matched byte for byte.

```sh
node tools/moss.js build examples/selection-collector/moss.json --out ../build
node tools/moss.js pack examples/selection-collector/moss.json --out ../candidate.zip
node tools/moss.js review examples/selection-collector/moss.json --out ../review
```

The ZIP SHA-256 was `4fc762663877c065584723b5f429f4d59461064bfbe06372f2b271b5125779ad`.
The review inventory recorded each packaged file and its hash.
