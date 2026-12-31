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
