# Studio project format proposal

The current source format is version 1. Its release field identifies a Chrome
package. A project can be opened and inspected locally before any code runs.

```sh
node tools/moss-inspect.js tests/fixtures/recovery/studio.json
node tools/moss.js check tests/fixtures/recovery/studio.json
node tools/moss.js build tests/fixtures/recovery/studio.json --out ../counter
```

The [counter](../../tests/fixtures/recovery/studio.json) and [collection
fixtures](../../tests/fixtures/studio-collection.json) exercise the current
format. The inspection function takes a parsed Studio project and returns
the file inventory, access rows and package findings. Its [test](../../tests/inspect.test.js)
compares reports from the local CLI with the same in-memory input.

## Migration

Keep the original file. Older version 1 sources can omit fields supplied by
Studio defaults. An existing five-placement collection retains its placements
and bindings. A two-placement starter is used for new projects. Newer source
versions open as read-only data with an exact-copy download.

Use the source file for visual edits and the developer archive for generated
file edits. Preserve the previous build before rebuilding. Check the access
diff, reopen the project and compare behavior against synthetic input.

This is a local proposal pending independent integration and upgrade testing.

Chrome verified the exact-copy path with a version 2 file containing an
unknown field, UTF-8 byte order mark, CRLF line endings and non-ASCII text.
The read-only dialog left the current draft intact. Before the fix, decoding
and re-encoding the project dropped its byte order mark. Save a copy now
downloads the original file bytes under its original name.

The inspector and CLI accept UTF-8 project descriptors with a byte order
mark, matching Studio's file import. Automated checks compared the inventory
from both commands with the in-memory inspector for the same fixtures. A
local handoff rehearsal also ran inspect, check and build from an otherwise
empty directory using absolute paths to the checkout. The build produced a
manifest without installing dependencies. This was an author-side rehearsal.
