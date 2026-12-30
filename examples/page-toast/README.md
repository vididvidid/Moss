# Moss local toast

This example exercises a page match, a local `.moss` file, a shared UI module, and a standalone export. It is designed to run with the Moss dashboard, Chromium, and a local HTTP server.

From the repository root, serve the fixture.

```sh
python3 -m http.server 8765 --bind 127.0.0.1 --directory examples/page-toast
```

1. Load Moss unpacked in Chromium, enable Allow User Scripts if the extension asks for it, and open its dashboard.
2. Import `examples/page-toast/page-toast.moss` from disk and enable the script.
3. Open `http://127.0.0.1:8765/moss-toast.html`. Activate **Show toast** with the mouse or keyboard. Expect a toast reading “Moss is working.”
4. Export the script as a standalone ZIP. Inspect the manifest and check that the export includes access for the fixture origin, with no host access beyond that needed for the example.
5. Disable the source script in Moss, unpack the ZIP, and load the export through **Load unpacked** in Chromium. Reload the fixture and repeat the interaction. Expect the same toast.
6. Disable the exported extension and reload the fixture. Activating the button should leave the page as it is.

Record the Moss revision, Chromium version, and actual results when running this smoke test. The source example was prepared against the documented API. Running it in Moss and verifying the exported bundle require the full source checkout.
