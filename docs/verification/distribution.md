# Distribution and recovery

## Personal testing

Use a disposable Chrome profile and a local fixture. Keep the editable source
and the unpacked folder together. Review the generated report before loading
the folder. For a signed-off change, record the version and SHA-256 of the ZIP.
Keep a backup of the selections separately from the extension files.

## Chrome Web Store

Prepare a candidate from a clean checkout. Run the checks, inspect the review
folder and verify permissions against the previous candidate. Describe the
purpose, data use, retention and deletion in the listing and privacy policy.
Chrome requires a privacy policy for products handling user information even
when storage is local. Obtain the publisher's approval before submission.

[Distribution](https://developer.chrome.com/docs/extensions/how-to/distribute)
· [User data guidance](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq)
· [Remote code guidance](https://developer.chrome.com/docs/extensions/develop/migrate/remote-hosted-code)

## Managed installation

Give the administrator the candidate ID, release, purpose, requested access,
owner, support contact and recovery procedure. Ask for approval for a defined
test group. If the administrator declines, record the decision and stop the
installation. Revisit the request only after the stated concern is resolved.

[Administrator request workflow](https://support.google.com/chrome/a/answer/10405494?hl=en)

## Rollback rehearsal

1. Export the current data and record counts. Keep the last working package.
2. In a disposable profile, install the candidate and add synthetic entries.
3. Reinstall the earlier files in the same directory. Reload and compare
   the saved entries, permissions, and the first action after restart.
4. If the old reader fails, retain the new data export and repair the migration
   before rollout. Restore the earlier backup only after reviewing its counts.
5. For a store rollback, the publisher selects the previous package, supplies
   a higher release number and reason, and checks the published status.
   Verify the installed version and data separately. A store rollback changes
   the package and leaves local storage in place.

[Chrome Web Store rollback](https://developer.chrome.com/docs/webstore/rollback)

## Local rollback result

On Chrome 159, the five-placement collector from commit `4192b79` opened a
synthetic quote in a disposable profile. The build at `72bb544` read it and
saved a second quote. The earlier build then displayed both quotations from the
same profile. Each build used the same unpacked directory. The source archive
and both builds were local. This tested collection compatibility for one project.
