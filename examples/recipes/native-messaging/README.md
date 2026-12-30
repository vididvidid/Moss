# Native echo recipe

Build this project from the Moss checkout.

```sh
node tools/moss.js build examples/recipes/native-messaging/moss.json --out ../moss-echo
```

Load the result unpacked. Open the popup and press **Send** before installing
the host to verify the missing-host message.

On Linux, copy `host-manifest.example.json` to `dev.moss.echo.json` under your
browser's user `NativeMessagingHosts` directory. For Chromium it is usually
`~/.config/chromium/NativeMessagingHosts/`. Replace the path with the absolute
path of the executable `echo.py`, and replace `YOUR_EXTENSION_ID` with the
ID shown on the extension card. Press **Send** again and expect the entered
message to be echoed. Remove the manifest to unregister the host.

The host echoes bounded JSON over its standard streams and performs no file
or network operations. The manifest allows only the installed example.
