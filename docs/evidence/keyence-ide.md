# KEYENCE offline IDE conversion evidence

**Passed on 2026-11-26 IST** for the synthetic **KV-8000** project profile in **KV STUDIO 12.41**. **Help → Version Info** reported 12.41. The Windows executable used by the editor for this CPU had file and product version 12.41.0.0. The project used the default single-CPU configuration and an every-scan Main module. Physical firmware and other profiles were outside this check.

| Action or command | Observed result |
|---|---|
| **File → New project**, choose **KV-8000**, in `MotionStudioProbe` enter `LD MR100`, `OUT MR101`, `LD CR2002`, `INC DM100` via **Edit → Edit list → Insert** | Plain-text paste produced two editable rungs. **Convert** reported zero errors and warnings, seven steps, six instructions. |
| `node motion-studio/native-validation/keyence/plan.js` | Generated the 1,527-byte fixture [List Editor body](../../motion-studio/native-validation/keyence/ide-evidence/motion-kv-list.txt). SHA-256 `5f19fd6907878b929626eeac752137f279d46be52ba51e6db8d976eade84be12`. |
| Create a fresh offline `MotionStudioFixture`, paste the generated list via **Edit → Edit list → Insert**, then **Convert** (`Ctrl+F9`) | Editable Main, 123 steps and 123 instructions. Conversion successful, zero errors and warnings. Signed instructions, including the `-1` fault state, converted. |
| **Save project** (`Ctrl+S`), switch projects, reopen from **File → Recent projects** and convert again | The [saved ladder reopened](../../motion-studio/native-validation/keyence/ide-evidence/fixture-reopened.jpg) and [converted again](../../motion-studio/native-validation/keyence/ide-evidence/fixture-reopened-conversion.jpg) with the same 123 steps and zero errors and warnings. |
| `node motion-studio/native-validation/keyence/capture.js list`, paste into a separate blank `MotionStudioCapture`, then **Convert** | Editable instrumented Main and successful conversion, 226 steps and instructions, zero errors and warnings. |
| **Open project** (`Ctrl+O`) and **Convert** both projects from the clean GitHub integration checkout | The retained project files reopened and converted without workstation backups, monitor settings or transfer caches. Fixture 123 instructions, capture 226 instructions, both with zero errors and warnings. |

The first mismatch was none. The exercised transfer method is plain-text insertion through List Edit in this profile. Native project files were saved by KV STUDIO.

| Native artifact | SHA-256 |
|---|---|
| [MotionStudioFixture.kpr](../../motion-studio/native-validation/keyence/MotionStudioFixture/MotionStudioFixture.kpr) | `3ccb7b3fef80f7bb55bed52b239d5568cdd4f1abe9df7a1b9b29c8c3ea6b36f9` |
| [Fixture Main.mod](../../motion-studio/native-validation/keyence/MotionStudioFixture/Main.mod) | `286c952142f4c5d42d59c1d348b69f6b40a4d511525d62ac36a31fcc355fad6a` |
| [MotionStudioCapture.kpr](../../motion-studio/native-validation/keyence/MotionStudioCapture/MotionStudioCapture.kpr) | `d121e0e0f17dae8bbcfb2bea36d61462222e97631d057b6df47d754d83be0322` |
| [Capture Main.mod](../../motion-studio/native-validation/keyence/MotionStudioCapture/Main.mod) | `cf4d3b874fdf8368325f0f47c11bf4239c9c63df258bf7b464a595bfd2e4b01c` |

Source was fingerprinted because Git metadata was unavailable. See the [offline record](keyence-offline.md) and the [worksheet for reproducing the transfer](../../motion-studio/native-validation/keyence/README.md). Keep each native project folder together.

## Exported graph conversion

**Passed on 2026-11-28 IST** with KV STUDIO 12.41 (12.41.0.0) and a fresh KV-8000 project. The input was a [new synthetic graph](../../motion-studio/native-validation/keyence/synthetic-graph.json) in Motion Studio's exported v2 shape with three steps, two feedback inputs, and three outputs.

```powershell
powershell.exe -NoProfile -File .\motion-studio\native-validation\keyence\run-fixture.ps1 -GraphPath .\motion-studio\native-validation\keyence\synthetic-graph.json
```

The 1,724-byte list matched the shared KEYENCE adapter output byte for byte. The runner verified the blank List Editor, inserted the list, and read the native Convert result of **139 instructions, zero errors, and zero warnings**. It saved `MotionStudioGraph.kpr` and its changed `Main.mod`, closed the temporary editor, and exited 0. The graph test ended at Convert and save. The [frozen simulator regression](keyence-simulator.md#graph-mode-regression-rerun) ran separately.

An acceptance-case JSON file supplied as `-GraphPath` failed validation with exit 1 before KV STUDIO opened or a run folder was created.

| File | SHA-256 |
|---|---|
| `run-fixture.ps1` | `14ec20523aa3324db124f8fd4e81e47f266832cfabca02f09996b43974b9e2c8` |
| `plan.js` | `43006ed49d9048c2e75d8452e0269f4c4af20dcf4899ffb839fdc52ef29aa6ce` |
| `synthetic-graph.json` | `559aa896d48ffc1eb005bc550ae8151134e2ec8bebe365722c5f1787c44c9eee` |
| `ladder-list.txt` | `0d1fac35823e7dd7d6ffc94f6c87a2fb7919f3f6a79509497e3a2756eb6beaf9` |
| `MotionStudioGraph.kpr` | `c2912d2a57b7da9dc88ef7ddbfce6c47db6c3519674376aaf02e236cfe2c4922` |
| `Main.mod` | `8c6bbce800f5ded56310b757beb041aabc16b7782d8ba6b69e94f300e045b7ec` |
