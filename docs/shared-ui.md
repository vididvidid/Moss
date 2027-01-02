# Moss shared UI

Import the component you use. Moss includes its dependencies automatically.
The dashboard has its own markup and styles for its controls, dialogs, forms,
and notices. The following modules are available to scripts and exported bundles.

| Component | Implementation | Existing caller | Dashboard equivalent |
| --- | --- | --- | --- |
| Button | [button.js](../src/modules/moss/ui/button.js) | Shared panel actions and modal actions | Toolbar buttons |
| Toast | [toast.js](../src/modules/moss/ui/toast.js) | [Page tools](../src/examples/page-tools.user.js) and the page-toast starter | Save and import notices |
| Panel | [panel.js](../src/modules/moss/ui/panel.js) | UI kit re-export only | Editor and options panels |
| Modal | [modal.js](../src/modules/moss/ui/modal.js) | Shared settings module | Import and export dialogs |
| Screen | [screen.js](../src/modules/moss/ui/screen.js) | The Snake example; games and boards, on the whole page or with `window: true`. `screen.button(label, open)` opens it from the page | None |
| Form | [form.js](../src/modules/moss/ui/form.js) | Shared settings module | Settings fields |

The UI core puts components in a closed shadow root. Use `core.root()` to
mount nodes that the component returns without attaching them.

## Preview

From the repository root, build and load the unpacked preview, then serve its
page and open `http://127.0.0.1:8765/ui.html`.

```sh
node tools/moss.js build examples/ui-preview/preview.moss --out ../moss-ui-preview
python3 -m http.server 8765 --bind 127.0.0.1 --directory examples/ui-preview
```

Use `button(label, on_click, options)` for an action. It returns a native
button. Append it to a Moss layer and call `remove()` to unmount it.
Options include `variant`, `small`, and `title`. Activate **Count** with the
mouse, Enter, and Space. Each action should advance the count by one.

Use `toast(message, { type, timeout, position })` for a temporary notice.
The returned `close()` ends the notice early. Click **Toast** twice. Both
notices should disappear automatically.

Use `panel({ title, body, position, width, actions, on_close })` to attach
a floating panel. Actions take `label`, `on_click`, and an optional
`variant`. Use the returned `close()` to remove it. **Panel** mounts or
closes the preview. Mount it repeatedly and check **Count in panel** responds
once per click.

Use `modal({ title, body, actions, dismiss_value })` for a dialog. Its promise
resolves with the selected action value or the dismissal value. The module
also exports `alert`, `confirm`, and `prompt`. Open **Open dialog** with Enter,
then use Tab and Escape. Tab should stay within the dialog and Escape should
return focus to its opener.

Use `form(definitions, initialValues)` to render fields and read their values
with `values()`. Each definition has a key, a label, and a type. Mount the
returned `el` in a form and remove that form to unmount the fields.
Press **Save name** with an empty field, then enter a name and submit again.
Expect a field error followed by a save confirmation.
