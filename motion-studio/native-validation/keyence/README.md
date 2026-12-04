# KEYENCE editable ladder

The frozen Motion Studio fixture passed offline conversion and simulator comparison in **KV STUDIO 12.41** (Windows executable version **12.41.0.0**) with a **KV-8000** project. The simulator ran the default single-CPU configuration in the saved synthetic project. Treat each new graph and each other version or model as a new verification case.

## Export from the graph

1. Draw the sequence, set each completion rule and replay the relevant faults in Motion Studio.
2. Under **Review generated logic**, click **Export KV list**. Open **KV-8000 device map** to review or export the symbol assignments. The list contains the editable instructions. The map documents which synthetic internal device each symbol uses.
3. Create a fresh offline **KV-8000** project in KV STUDIO 12.41. Place the cursor in the first empty cell of the every-scan Main module. Open **Edit → Edit list** (`Ctrl+Shift+D` on the tested shortcut layout), paste the list as plain text, and click **Insert**. KV STUDIO supplies the module terminators.
4. Inspect the editable rungs and run **Convert** (`Ctrl+F9`). Save the project and reopen it to confirm the rungs persisted. Test your simulated sequence with explicit initialization, using the device map to stage and read values. Export and paste into a fresh module when the graph changes so devices and their assignments stay in sync.

For the frozen fixture, the native [MotionStudioFixture.kpr](MotionStudioFixture/MotionStudioFixture.kpr) already contains the converted and reopened Main. Keep its folder together when moving it. The [IDE evidence](../../../docs/evidence/keyence-ide.md) records the observed results and the fixture list hash.

The adapter consumes a validated `neutral-rungs/v1` export. It preserves rung and action order, uses signed 16-bit data words for the four state registers, and allocates Boolean signals in address order using the internal relay groups starting at `MR100`. Assignments are deterministic for a given graph. Changing the order or membership of signals can change device assignments. Use a fresh synthetic project to avoid collisions with existing device uses. The exported list has no project configuration, physical I/O bindings or restart logic.

## Convert an exported graph with one command

In Motion Studio, use **Export graph** to save the editable `motion-graph.json`. Use an interactive Windows session with Windows PowerShell 5.1, Node 18+, and English KV STUDIO 12.41. Run the following command from the repository root.

```powershell
powershell.exe -NoProfile -File .\motion-studio\native-validation\keyence\run-fixture.ps1 -GraphPath .\motion-graph.json
```

The runner validates the graph with the shared Motion Studio compiler and generates the KEYENCE list. It inserts the list into a fresh KV-8000 project, checks Convert, and saves `MotionStudioGraph.kpr`. It prints the temporary folder with `ladder-list.txt` and the native project under `generated\MotionStudioGraph`. This mode ends after saving the native project. Use the separate frozen check below for simulator regression. The [synthetic graph](synthetic-graph.json) is the input from the [conversion test](../../../docs/evidence/keyence-ide.md#exported-graph-conversion).

## Run the frozen check with one command

Use an interactive Windows session with Windows PowerShell 5.1, Node 18+, and the English KV STUDIO 12.41 installation. The command uses the registered `.kpr` launcher and needs port 8501 available at startup. Run the following command from the repository root.

```powershell
powershell.exe -NoProfile -File .\motion-studio\native-validation\keyence\run-fixture.ps1
```

The command generates the capture ladder with `capture.js list`. It opens a copy of the archived fixture to launch KV STUDIO, then uses **New project** to create a blank KV-8000 project under the run folder. It verifies the empty List Editor, inserts the generated list, checks Convert, and saves the resulting native project. Windows UI Automation handles those steps and starts the simulator scans.

The runner waits for `[27, 6, 27]`, captures over loopback Host Link, confirms PROGRAM/stop, runs the existing decoder and comparator, and closes its KV STUDIO instance. The printed run folder contains `capture-list.txt`, the native project under `generated\MotionStudioGenerated`, `observed-words.json`, and `captured.csv`. A successful run reports `MATCH: 27 captured scans across 5 cases.` See the [generation and insertion test evidence](../../../docs/evidence/keyence-simulator.md#one-command-generation-and-insertion-test).

## Reproduce the frozen check

From the repository root:

```powershell
node motion-studio/native-validation/keyence/test.js
node motion-studio/native-validation/keyence/plan.js
node motion-studio/native-validation/keyence/plan.js motion-neutral-rungs.json
node motion-studio/native-validation/keyence/plan.js --graph motion-graph.json
node motion-studio/native-validation/keyence/capture.js list
```

The first command tests the emitted list, graph input, capture decoder, and Host Link requests and replies locally. The planner prints the List Editor body for the frozen fixture, exported neutral rung JSON, or an exported graph. The last command prints the synthetic capture-only program containing the frozen fixture. Paste it into a separate blank Main, convert, and save it. You can also open the saved synthetic [MotionStudioCapture.kpr](MotionStudioCapture/MotionStudioCapture.kpr) used for simulator evidence.

Start **Simulator** (`Ctrl+F2`) and check the title shows **Simulator: KV-8000**. Verify `DM200` through `DM202` are zero at the stopped starting state. In the simulator, use **Debug → RUN/cont. scan** and pause when `DM200` reaches 27. A conditional jump in the capture program bypasses the entire measured block after the last vector. Read `DM200 = 27` and `DM202 = 27` at the end. `DM201` is the per-case invocation count, which finishes at 6.

Each measured block first resets state when a new case begins, stages all four input bits, reads the current per-case invocation count, increments the independent counters at the entry to the inline candidate, executes the candidate once in order, and records the post-scan values before advancing the schedule. The candidate contains no jumps or alternate entries. The wrapper takes the vector bits from the fixture and preserves the measured observations. Capture data does not enter list generation.

### Read the paused simulator over Host Link

Run the synthetic capture project as the only local simulator. After the run, pause it and execute these commands from the repository root.

```powershell
$words = node motion-studio/native-validation/keyence/capture.js capture
if ($LASTEXITCODE -ne 0) { throw 'Simulator capture failed.' }
$words | Set-Content -Encoding ascii observed-words.json
$csv = node motion-studio/native-validation/keyence/capture.js decode observed-words.json
if ($LASTEXITCODE -ne 0) { throw 'Capture decode failed.' }
$csv | Set-Content -Encoding ascii captured.csv
node motion-studio/native-validation/check.js compare captured.csv
```

`capture` takes no arguments and sends only `RDS` reads to `127.0.0.1:8501`. It reads the ranges below, checks the final counters before and after readback, validates initialization and invocation counts, and writes observed words as JSON. Connection errors, timeouts, and invalid or incomplete readbacks exit nonzero with empty stdout. If the counters are short of `[27, 6, 27]`, resume the synthetic fixture, pause again, and retry. The independent comparator checks the observed inputs and outputs against the frozen expectations. See the [Host Link simulator result](../../../docs/evidence/keyence-simulator.md#host-link-command).

### Read the values manually

In **Monitor/Simulator → Batch monitor window**, read the ranges below. Select the top **Device** cell, type the starting address and press Enter. Scroll as necessary and wait for values to refresh. The DEC 16BIT view displays `65535` for the bit pattern of `-1`.

| Range | Field in the observed JSON | Contents |
|---|---|---|
| `DM200–DM202` | `cursor`, `finalCaseCount`, `calls` | Final scheduler cursor, last case entry count, and independent total entry count |
| `DM300–DM326` | `step` | Post-scan Step |
| `DM330–DM356` | `age` | Post-scan Age |
| `DM360–DM386` | `io` | Packed `MR100–MR115`, including staged input relays and post-scan outputs |
| `DM390–DM416` | `after` | Post-invocation per-case count |
| `DM420–DM446` | `before` | Pre-invocation per-case count |
| `DM450–DM464` | `initial` | Five consecutive triples of pre-case Step, Age and packed relays for edge history |

Keep screenshots or another raw readback source. Transcribe the words into a JSON record shaped like [observed-words.json](simulator-evidence/observed-words.json), then run `decode` and `compare` as above. See the [simulator report](../../../docs/evidence/keyence-simulator.md) for the archived manual readback.
