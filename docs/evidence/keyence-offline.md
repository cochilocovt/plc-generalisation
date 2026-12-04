# KEYENCE offline and browser evidence

**Passed on 2026-11-26 IST.** Node v24.14.1 on Windows. The workspace did not have Git metadata. Source files below identify the tested snapshot alongside the [core and fixture fingerprints](rockwell-offline.md#source-fingerprint).

| Command from repository root | Observed result |
|---|---|
| `node motion-studio/test.js` | Exit 0. 33,824 bounded comparisons and 6,272 transitions across 196 reachable demo states. |
| `node motion-studio/native-validation/check.js` | Exit 0. All 27 frozen observations matched the graph, neutral ladder and interpreted ST. |
| `node motion-studio/native-validation/keyence/test.js` | Exit 0. 27 frozen observations of the emitted KV list, device-map and rung rejections, capture-wrapper structure and four rejected synthetic readbacks. |
| `node motion-studio/native-validation/rockwell/test.js` | Exit 0. 27 offline plan observations and all profile and capture-interface rejections passed. |

## Browser verification

Tested in Edge against the buildless app on a loopback HTTP server. Start `python -m http.server 8765 --bind 127.0.0.1 --directory motion-studio` from the repository root, then run the following from that same directory in another PowerShell session. Use a fresh scratch directory if it already contains data.

```powershell
New-Item -ItemType Directory -Path output/playwright -Force | Out-Null
Copy-Item motion-studio/native-validation/keyence/browser-qa.js output/playwright/qa.js
Set-Location output/playwright
node -e "const fs=require('node:fs'); const {graph}=require('../../motion-studio/native-validation/fixtures.json'); fs.writeFileSync('fixture-graph.qa.json',JSON.stringify(graph)); fs.writeFileSync('invalid-graph.qa.json',JSON.stringify({...graph,steps:[]}));"
npx --yes --package @playwright/cli@0.1.25 playwright-cli -s=motion-studio-qa open http://127.0.0.1:8765/ --browser=msedge
npx --yes --package @playwright/cli@0.1.25 playwright-cli -s=motion-studio-qa run-code --filename qa.js
Get-FileHash -Algorithm SHA256 -LiteralPath motion-kv-list.txt,motion-kv-device-map.csv
npx --yes --package @playwright/cli@0.1.25 playwright-cli -s=motion-studio-qa close
```

Observed `PASS: normal replay, scan-nine fault inspection, undo, fixture import, KV downloads, invalid import retention and missing adapter recovery.` The 11-scan demo faulted on scan 9 when Belt was removed from Feed part. Inspect fault highlighted S01, and Undo restored completion. The invalid import retained the previous graph. An intentionally blocked `keyence.js` disabled the KV export and left ST export available. Reloading with the script restored recovered the KV export. The loopback server reported a missing favicon. The app had no unexpected script failure.

| Browser download | SHA-256 |
|---|---|
| [motion-kv-list.txt](../../motion-studio/native-validation/keyence/ide-evidence/motion-kv-list.txt) | `5f19fd6907878b929626eeac752137f279d46be52ba51e6db8d976eade84be12` |
| [motion-kv-device-map.csv](../../motion-studio/native-validation/keyence/ide-evidence/motion-kv-device-map.csv) | `7533019f13aa2541da42830503c749901016923f4360ced286eada90c1380c69` |

The browser list matched the exact 1,527 bytes submitted to the [KV STUDIO conversion](keyence-ide.md). No unexpected mismatch was observed.

| Tested source | SHA-256 |
|---|---|
| `motion-studio/index.html` | `9c7dc38f4292a08a070ddcc375443394279a378704f2001177e1ad7c4484b31d` |
| `motion-studio/ui.js` | `cca9a0ea9ad18292619e6d2b324735e6940ab87452296f241540dc7c1eb75629` |
| `motion-studio/keyence.js` | `7c7377652cb64863eb868e02f7455e5eef934f2dd9ae868740c4de2d71a4aa34` |
| `motion-studio/native-validation/keyence/plan.js` | `63214e44ca03dece1ccbe84e5e9be1c927dadaa312eeec813fe337e3ceeb3519` |
| `motion-studio/native-validation/keyence/test.js` | `7020041e8ece8402d023cffb5a58c3e62abf2379393065ae26d46a656b9c6452` |
| `motion-studio/native-validation/keyence/browser-qa.js` | `3048bacb48c480e33d5b573ac921e785330c17ea6c9bc90207f43ce86a6f1017` |

The [simulator report](keyence-simulator.md) records the capture implementation fingerprint.
