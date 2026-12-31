# Local prototypes

These projects are isolated from the public starter catalog. Build one from
the repository root with the offline CLI. Use disposable Chrome profiles and
synthetic data for the tests.

```sh
node tools/moss.js build examples/pilots/tab-session/moss.json --out ../tab-session
```

| Project | Local verification |
| --- | --- |
| [Tab session](tab-session/moss.json) | Save three addresses, close two, select one existing and one closed tab. Only the closed tab opens. |
| [Focus](focus/moss.json) | Save a task and reload the new tab. Disable the extension to restore the prior new tab. |
| [Monitor](monitor/moss.json) | Serve a small text file at `http://127.0.0.1:8765/status.txt`. Change it once and stop the worker. The next check retains one change record. |
| [Provider](provider/moss.json) | Cancel a local translation and retry offline. The demo recognizes three phrases and has no network grants. |
| [Cleanup](cleanup/moss.json) | Preview old synthetic records, cancel and confirm. Only the sample records in the extension's storage are eligible. |

The site and reading builds are generated from a validated personal recipe in
Studio. The site test checked duplicate targets, pause, resume and reload.
The reading test added 5,000 paragraphs in 3.4 ms in one local run. This is
a fixture insertion time. Idle work and interaction latency need separate
measurements before catalog expansion.
