# Logix Echo capture evidence

**Blocked on 2026-11-26 IST.** The [Windows host inventory](rockwell-ide.md#reproduce-the-inventory) found zero matching Echo entries in the locations searched. Echo build, entitlement, and compatibility with an exact Logix controller profile remain unverified. Capture also requires an IDE-verified native routine and independently observed invocation counts.

The run produced zero measured rows. No Echo routine invocations were observed, and no capture CSV or vendor comparison result was produced. The offline harness tests used a test driver.

The first mismatch is unavailable because no measured rows could be compared. No native candidate revision exists. Source fingerprints for the fixture, harness and comparator are in the [offline report](rockwell-offline.md#source-fingerprint).

## Commands pending a measured capture

After collecting and retaining a raw, independently instrumented capture with the [licensed-workstation handoff](../../motion-studio/native-validation/rockwell/README.md), run these commands from the repository root. `expected.csv` is a reference for the CSV shape and expected observations. Supply the independently captured rows in `captured.csv`.

```powershell
node motion-studio/native-validation/check.js reference | Set-Content -Encoding ascii expected.csv
node motion-studio/native-validation/check.js compare captured.csv
```

Record the exact IDE, Echo and controller profile, hashes of the native candidate and fixture, initialization and invocation-count observations, and the comparator output. The acceptance target is 27 matching scan rows across five cases.
