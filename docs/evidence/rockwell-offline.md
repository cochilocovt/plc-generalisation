# Rockwell offline evidence

**Passed locally on 2026-11-26 IST** using Node.js v24.14.1 on Windows. The Rockwell ladder plan is **unverified** for native use.

## Reproduce

Run from the repository root.

```powershell
node --version
git rev-parse HEAD
node motion-studio/test.js
node motion-studio/native-validation/check.js
node motion-studio/native-validation/rockwell/test.js
node motion-studio/native-validation/rockwell/plan.js
```

| Command | Observed result |
|---|---|
| Motion Studio tests | Exit 0. 6,272 transitions across 196 reachable demo states and 33,824 bounded scan comparisons. Scenario and regression checks passed. |
| Native validation self-test | Exit 0. 27 frozen scan checks across 5 cases matched the graph evaluator, neutral ladder and locally interpreted ST. No vendor capture was supplied. |
| Rockwell tests | Exit 0. Plan mapping and 27 offline plan observations passed. Tests rejected 11 invalid exports, 6 profile or baseline prerequisite failures and 8 malformed capture readbacks. Profile tests used test metadata and capture tests used a test driver. |
| Rockwell plan CLI | Exit 0. The fixture produced `rockwell-ladder-plan/v1` JSON with 14 tags, 17 ordered rungs, status `unverified` and `profile: null`. |

All offline comparisons matched. The rejection tests supplied deliberate invalid inputs.

## Source fingerprint

`git rev-parse HEAD` reported that the workspace was outside a Git repository. The commits identified in the historical handoff could not be verified here. These SHA-256 fingerprints identify the tested source files. Use `Get-FileHash -Algorithm SHA256 -Path <file>` to reproduce a fingerprint.

| Source from repository root | SHA-256 |
|---|---|
| `motion-studio/core.js` | `88D69179DA1C8F2D9C823F24FEEA9B572236F3F7D9775565AFE87351DDB2B6D8` |
| `motion-studio/test.js` | `CBB274B4403AB5FCA81B205E34904B78DC7E0386608AE7A878940C50B7D73473` |
| `motion-studio/native-validation/check.js` | `2C02D413A086E4DAC0007FEADFB13F27EE9D6BEBE0C4983DD1F2899ABC2FE285` |
| `motion-studio/native-validation/fixtures.json` | `9D3B3F9935C739D3EE57D001295FC678FC7D3B9E9DD76AA3CEED12E294E424C6` |
| `motion-studio/native-validation/rockwell/capture.js` | `54E80FB534056BF4A7C280E6BC3D1CD829C0F006E94E3AE70A990B7F28FA62C3` |
| `motion-studio/native-validation/rockwell/plan.js` | `6A1DAE9B5DDF45BD50B843A4C657FB49AA566EAC1021C091EBBDD416556DC0C7` |
| `motion-studio/native-validation/rockwell/profile.js` | `95F24FCBF7C43EFE52390ABA6CA310AF164D67757924F3F3EF1AE51D003CC565` |
| `motion-studio/native-validation/rockwell/test.js` | `D7C3FC6CAE2842E1A0D0AED28A8730D7BF7E442D3366CE722E91F99A8E6F9E29` |

Vendor gates remain blocked. See the [Studio 5000 report](rockwell-ide.md) and [Logix Echo report](rockwell-echo.md).
