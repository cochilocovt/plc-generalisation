# KEYENCE simulator evidence

**Passed on 2026-11-26 IST.** KV STUDIO 12.41 (12.41.0.0) in **Simulator: KV-8000**, using the native [MotionStudioCapture.kpr](../../motion-studio/native-validation/keyence/MotionStudioCapture/MotionStudioCapture.kpr). See the [IDE report](keyence-ide.md) for the project and module fingerprints.

1. In the synthetic two-rung probe, start Simulator (`Ctrl+F2`) and allow it to reach a stopped scan boundary. `DM100` was zero. Two **Debug → Execute 1 scan** commands produced successive readings of 1 and 2. The counter was incremented by an unconditional rung.
2. Start the saved capture project in the simulator. In **Batch monitor window**, `DM200`, `DM201` and `DM202` each read zero before execution. Use **Debug → RUN/cont. scan** and then **Pause** after the scheduler reached 27. The conditional jump ahead of the candidate prevents subsequent calls after the limit. Batch Monitor showed [`DM200 = 27`, `DM201 = 6`, `DM202 = 27`](../../motion-studio/native-validation/keyence/simulator-evidence/DM200-final.jpg).
3. Read the scheduler, invocation counts, initialized state, and state and relay words from the paused simulator. The two invocation counters are native increments at the start of the candidate's single inline block. The vector cursor is a separate increment after the post-scan samples. The block has no internal jumps. Each case's first before-count was zero, and every observed before/after pair increased by one. The observed case sizes were 5, 7, 5, 4 and 6.
4. Transcribe the displayed words into [observed-words.json](../../motion-studio/native-validation/keyence/simulator-evidence/observed-words.json). The Batch Monitor screenshots for all ranges are kept beside the JSON and are indexed by starting address. The relay snapshots were read from the native packed MR word after the same invocation. The comparator independently checked all four staged inputs and all three outputs.

From the repository root:

```powershell
$evidence = 'motion-studio/native-validation/keyence/simulator-evidence'
node motion-studio/native-validation/keyence/capture.js decode "$evidence/observed-words.json" |
  Set-Content -Encoding ascii "$evidence/captured.csv"
node motion-studio/native-validation/check.js compare "$evidence/captured.csv"
```

Observed `MATCH: 27 captured scans across 5 cases. This command does not authenticate the capture or verify native import.` Exit 0. First mismatch was none. The [captured CSV](../../motion-studio/native-validation/keyence/simulator-evidence/captured.csv) comes from the saved simulator readbacks.

| Revision evidence | SHA-256 |
|---|---|
| `capture.js` | `a95568b5ece189b981d98690a1cbde785497b884132e41efa5ecb44baf0e8117` |
| `fixtures.json` | `9d3b3f9935c739d3ee57d001295fc678fc7d3b9e9dd76aa3ceed12e294e424c6` |
| `check.js` | `2c02d413a086e4dac0007feadfb13f27ee9d6bebe0c4983dd1f2899abc2fe285` |
| `observed-words.json` | `a1004952face6dd2db5190fcfd81f55e622b6e4382504412f6791f4defb7ccd7` |
| `captured.csv` | `f808e89ba29bb5ae9ea4d5c2cbf8c20ee5068ef59d198957f333f0edef896234` |

This evidence covers the frozen synthetic cases and the named simulator profile. Hardware timing, actual device state, and machine restart policy remain outside this run.

## Host Link command

**Passed on 2026-11-27 IST.** The test used Node 24.14.1 and a fresh copy of the same synthetic `MotionStudioCapture.kpr` in KV STUDIO 12.41 (executable version 12.41.0.0). The sole simulator window showed **Simulator: KV-8000**. The KEYENCE communication process owned the `127.0.0.1:8501` listener.

1. Run `node motion-studio/native-validation/keyence/capture.js capture` before running the fixture. The command read `[0, 0, 0]` from `DM200–DM202`, reported the expected completed counters `[27, 6, 27]`, and exited 1 with empty stdout. A closed simulator and an attempted host argument also produced exit 1 and empty stdout.
2. Run and pause the fixture in KV STUDIO. Run `capture.js capture` again as shown in the [reproduction procedure](../../motion-studio/native-validation/keyence/README.md#read-the-paused-simulator-over-host-link). It exited 0 and returned 153 device words. The cursor, last case count, and total invocation count were `[27, 6, 27]`. Every JSON value matched the archived Batch Monitor readback.
3. Run `capture.js decode` on that JSON, then `check.js compare` on the resulting CSV. The comparator reported `MATCH: 27 captured scans across 5 cases.` and exited 0. There was no mismatch. The decoded CSV was byte-for-byte identical to the [archived capture](../../motion-studio/native-validation/keyence/simulator-evidence/captured.csv).

| Input or output | SHA-256 |
|---|---|
| `capture.js` with Host Link command | `1f164095b4ec989bf6b2f08283480f6fb0d3d06b985b27a538f1ac408a20486a` |
| `fixtures.json` | `9d3b3f9935c739d3ee57d001295fc678fc7d3b9e9dd76aa3ceed12e294e424c6` |
| `check.js` | `2c02d413a086e4dac0007feadfb13f27ee9d6bebe0c4983dd1f2899abc2fe285` |
| Captured Host Link JSON | `07e968932c9b0dbce07ff7f348dc03a96e5718b0f050dfcf37a2ee1c7d6d4af6` |
| Decoded CSV | `f808e89ba29bb5ae9ea4d5c2cbf8c20ee5068ef59d198957f333f0edef896234` |

## Simulator lifecycle probe

Tested on 2026-11-27 IST with a fresh copy of the recorded KV-8000 project in KV STUDIO 12.41 (12.41.0.0). The experiment used the sole synthetic simulator and its KEYENCE-owned loopback Host Link listener at `127.0.0.1:8501`.

| Operation | Observed result |
|---|---|
| Open the project with the registered `.kpr` launcher | The synthetic project opened in Editor mode. Port 8501 had no listener. |
| Enter Simulator mode (`Ctrl+F2`) | The UI entered **Simulator: KV-8000**, and the loopback listener appeared. `?K` returned `57`, `?M` returned `0`, and `DM200–DM202` read `[0, 0, 0]`. |
| Send Host Link `M1` to the fresh simulator | It acknowledged `OK`, and `?M` returned `1`. The fixture counters stayed at `[0, 0, 0]` and `capture.js capture` rejected the incomplete run with exit 1. |
| Select **Debug → RUN/cont. scan** | The fixture reached `[27, 6, 27]`. While the simulator was still in RUN and before selecting Pause, `capture.js capture` and `capture.js decode` produced a CSV identical to the archived capture. `check.js compare` returned `MATCH: 27 captured scans across 5 cases.` The CSV SHA-256 was `f808e89ba29bb5ae9ea4d5c2cbf8c20ee5068ef59d198957f333f0edef896234`. |
| Send Host Link `M0` after capture | It acknowledged `OK`, `?M` returned `0`, and the UI selected **PROGRAM/stop**. The counters stayed at `[27, 6, 27]` and another capture returned identical JSON. |
| Resume with **RUN/cont. scan**, then use **Pause** (`F6`) | The UI selected **Pause** and `?M` still returned `1`. The counters stayed at `[27, 6, 27]`. |
| Return to Editor and select **Convert** (`Ctrl+F9`) | Conversion succeeded with 226 instructions, zero errors, and zero warnings. The installed launcher registration exposed an Open verb. A supported command-line or COM procedure for Convert and initial simulator startup remains unverified. |

The fixture stops recording at vector 27, so the capture completed without the F6 pause. Host Link PROGRAM/stop preserves the recorded words on this profile. True Debug Pause, initial simulator entry, and starting continuous scans on this fresh fixture used KV STUDIO controls. The mode commands were a separate simulator experiment. The repository capture command continues to use read requests only.

## One-command workstation test

**Passed on 2026-11-27 IST.** The [workstation command](../../motion-studio/native-validation/keyence/README.md#run-the-frozen-check-with-one-command) ran on Windows PowerShell 5.1 in an interactive Windows session with KV STUDIO 12.41 (12.41.0.0). It opened a separate temporary copy of the synthetic KV-8000 project in the presence of another open Editor window.

1. UI Automation invoked Convert and read the native result of 226 instructions, zero errors, and zero warnings. It then invoked Simulator and RUN. The runner verified the stopped simulator's model and zero counters before starting scans.
2. The runner reached `[27, 6, 27]` and closed the polling connection before running `capture.js capture`. It saved the readback and used a new loopback connection for PROGRAM/stop. The mode query confirmed `0`.
3. The existing decoder and comparator reported `MATCH: 27 captured scans across 5 cases.` The command exited 0 and the CSV was byte-for-byte identical to the [archived capture](../../motion-studio/native-validation/keyence/simulator-evidence/captured.csv). The temporary editor exited, port 8501 was released, and the original Editor window remained open.

The occupied-listener test exited 1 before opening another project. During development an overlapping polling connection caused capture to time out. The successful command uses sequential connections.

| File | SHA-256 |
|---|---|
| `run-fixture.ps1` | `bb541f9618dd098b5819f01f54e2f8a42d6ad4da30d6fb71edeb4e5f66f348de` |
| `KvStudioUi.cs` | `12ec7e857d34cd64b9150cc53378fd86220876ad9a1836ccd0e26c7e967c7a4c` |
| `observed-words.json` | `07e968932c9b0dbce07ff7f348dc03a96e5718b0f050dfcf37a2ee1c7d6d4af6` |
| `captured.csv` | `f808e89ba29bb5ae9ea4d5c2cbf8c20ee5068ef59d198957f333f0edef896234` |

## One-command generation and insertion test

**Passed on 2026-11-28 IST.** The [workstation command](../../motion-studio/native-validation/keyence/README.md#run-the-frozen-check-with-one-command) ran on Windows PowerShell 5.1 with KV STUDIO 12.41 (12.41.0.0).

1. The runner generated a 3,145-byte mnemonic list with `capture.js list`. The saved list matched the generator output byte for byte. The archived project copy launched the pinned editor. The runner created a separate blank `MotionStudioGenerated.kpr` in its temporary output folder.
2. The runner verified the empty List Editor and complete inserted text. KV STUDIO converted 226 instructions with zero errors and zero warnings. Save persisted the changed `Main.mod` in the generated project.
3. The generated project reached `[27, 6, 27]` in Simulator mode. The runner captured the results over loopback, confirmed PROGRAM/stop, and exited 0 after the independent comparator reported `MATCH: 27 captured scans across 5 cases.` The CSV matched the archived capture byte for byte. The temporary editor exited and the loopback listener closed.

| File | SHA-256 |
|---|---|
| `run-fixture.ps1` | `90011641520a9744967b614a2eaf711aa73bb77b824d8355f64ff4e99fa95d2b` |
| `KvStudioUi.cs` | `a14ce1d3564b40f8e1a8e656beb141c1e9b4a42eaa264a2dfd1dc2419f8a6e06` |
| `capture-list.txt` | `5a50b29130856d1d19ce9013bbcce666e0937fa4921024b41410b69dd22989a4` |
| `MotionStudioGenerated.kpr` | `83f47c859c0800d0d1b60893355a97ee3a59864e883971139996331a7afcfe3f` |
| `Main.mod` | `28d9b3cad4881bab45a5a6c34903b93c00c4a2eda5a9da683a88db1795066f3c` |
| `captured.csv` | `f808e89ba29bb5ae9ea4d5c2cbf8c20ee5068ef59d198957f333f0edef896234` |

## Graph mode regression rerun

**Passed on 2026-11-28 IST** with KV STUDIO 12.41 on the synthetic KV-8000 fixture after adding `-GraphPath`. The [no-argument run](../../motion-studio/native-validation/keyence/README.md#run-the-frozen-check-with-one-command) generated and inserted the frozen fixture into a new blank project. Convert reported 226 instructions, zero errors, and zero warnings.

The simulator reached `[27, 6, 27]`. The runner captured over loopback, confirmed PROGRAM/stop, and exited 0 after the existing comparator reported `MATCH: 27 captured scans across 5 cases.` The resulting CSV was byte-for-byte identical to the archived capture with SHA-256 `f808e89ba29bb5ae9ea4d5c2cbf8c20ee5068ef59d198957f333f0edef896234`. The successful run used `run-fixture.ps1` SHA-256 `14ec20523aa3324db124f8fd4e81e47f266832cfabca02f09996b43974b9e2c8`. The temporary editor and loopback listener closed.
