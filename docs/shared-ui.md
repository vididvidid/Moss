# Moss shared UI

Import the component you use. Moss includes its dependencies automatically.
The dashboard has its own markup and styles for its controls, dialogs, forms,
and notices. The following modules are available to scripts and exported bundles.

| Component | Implementation | Existing caller | Dashboard equivalent |
| --- | --- | --- | --- |
| Button | [button.js](../src/modules/moss/ui/button.js) | Shared panel actions and modal actions | Toolbar buttons |
| Toast | [toast.js](../src/modules/moss/ui/toast.js) | [Page tools](../src/examples/page-tools.user.js) and the page-toast starter | Save and import notices |
| Panel | [panel.js](../src/modules/moss/ui/panel.js) | [Page tools](../src/examples/page-tools.user.js), through `moss/ui` | Editor and options panels |
| Modal | [modal.js](../src/modules/moss/ui/modal.js) | Shared settings module | Import and export dialogs |
| Form | [form.js](../src/modules/moss/ui/form.js) | Shared settings module | Settings fields |

The UI core puts components in a closed shadow root. Use `core.root()` to
mount nodes that the component returns without attaching them.
