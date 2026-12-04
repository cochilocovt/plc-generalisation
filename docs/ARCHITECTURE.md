# Architecture and behavior contract

## End-to-end model

```mermaid
flowchart LR
  UI[Motion graph editor] --> G[Validated graph contract]
  G --> Spec[Independent graph evaluator]
  G --> C[Deterministic compiler]
  C --> R[Ordered neutral rungs]
  R --> LD[Neutral ladder view / JSON]
  R --> ST[Generated ST body]
  R --> L[Neutral rung evaluator]
  ST --> I[Emitted ST interpreter]
  P[Virtual feedback / input fixture] --> Spec
  P --> L
  P --> I
  Spec --> V[Compare observations per scan]
  L --> V
  I --> V
```

| File | Responsibility |
|---|---|
| [index.html](../motion-studio/index.html) | Static layout and CSS, loads the three scripts, no build step |
| [ui.js](../motion-studio/ui.js) | Chart editor, selection, history, validation messages, replay controls, browser storage and downloads |
| [core.js](../motion-studio/core.js) | Graph validation/migration, reference transitions, ordered-rung compilation, ST emission and parsing, replay |
| [keyence.js](../motion-studio/keyence.js) | Maps validated ordered rungs to KV-8000 List Editor instructions and a synthetic device manifest |
| [test.js](../motion-studio/test.js) | Transition, scenario, invalid-input, mutation and reachability regressions |
| [native-validation/](../motion-studio/native-validation/README.md) | Independent frozen expectations, strict capture comparator and instructions; no vendor runtime |
| [native-validation/rockwell/](../motion-studio/native-validation/rockwell/README.md) | Offline instruction plan downstream of ordered neutral rungs, exact profile checks and emulator capture interface |
| [pilot/](../pilot/README.md) | Earlier counter research; no runtime coupling to Motion Studio |

## Project data

The top-level object is `{schema, tickMs, tracks, sensors, steps, feedback}` with schema `motion-studio/v2`. The [frozen graph fixture](../motion-studio/native-validation/fixtures.json) is a minimal real example inside its `graph` field.

- `tracks`: 1–8 symbolic Boolean outputs. `sensors`: 0–8 symbolic Boolean feedback inputs. Names begin with a letter, contain only ASCII letters/digits, are at most 24 characters, and are case-insensitively unique across both lists. Built-ins, internal state, reserved tokens and the `Prev` prefix are unavailable.
- `steps`: 1–8 ordered objects `{id,label,on,wait,ticks}`. IDs match `S00`-style syntax and are unique; editing order does not rename IDs. Labels are nonblank and at most 32 characters. `on` lists distinct declared outputs; `wait` is `time` or a declared sensor. `ticks` is an integer 1–100. A graph column is a logical step, not a time-scaled interval.
- `tickMs`: nominal scan interval, integer 10–1000. It controls display/simulated timestamps, not emitted logic, which uses scan counts.
- `feedback`: optional entries within a required array. An entry `{sensor,source,scans}` has one declared sensor and either a declared output with 1–100 consecutive scans until assertion or `null` for a one-scan external pulse at absolute replay scan 1–825. No configuration means the simulated sensor stays low. This configuration does not affect generated logic.
- Exact v1 shape is migrated by `validate`. The original example’s matching tracks, sensors and steps get known links; other v1 graphs retain their logic but get no inferred links. That can change their replay result. Older locally saved v1 graphs are read under the same historical storage key. Graph import is capped at 50 KB; browser storage is best-effort, not a backup.

## Scan semantics

The synthetic initial state is `Step=0`, `Age=0`, previous bits false. Numeric state `-1` means Fault, `0` Idle, and `1..N` refer to current positions in the graph. Graph preview and browser CSV use stable step IDs plus literal Idle/Fault. Apply these rules in order:

1. Sample the complete Boolean input vector. Omitted or non-true values are false in the local model. Trip wins over every other event, including Reset. Reset returns to Idle, including from Fault.
2. Only a fresh Start rising edge from Idle enters the first step. Held Start through a reset cannot launch a later cycle without a sampled low and a new rise.
3. An active step either advances on its counted delay or waits for a fresh feedback edge. Fresh feedback wins on the deadline scan. If the input stays high from before entry, it cannot satisfy the wait until a low and then a new high are sampled. A rise sampled on the scan that *enters* the waiting step does not also advance it.
4. Commit at most one transition. A newly entered step has age zero. The last step returns to Idle. Untimed waits do not exist. Fault stays latched without Reset and Idle/Fault command all modeled outputs off; neither state is a physical safety assertion.
5. Compute every output from the committed step; refresh remembered Start/feedback even when tripped, idle, or reset. Replay observations use post-scan state/outputs and that scan’s sampled inputs.

Internally the compiler gates choices using `Advanced`, writes `NextStep`/`NextAge`, commits once, then emits one coil path per output (OR across active steps, constant false if unused) and samples edge history. A rung’s `branches` is an OR of series contacts: `[]` means never; `[[]]` means always. `Step`, `Age`, `NextStep`, and `NextAge` are intended signed integers; `Advanced`, the remembered bits, and I/O symbols are Boolean. The ST artifact is a routine body: initialization, declarations, call context and target dialect remain external. The reader only parses the emitted subset.

## Emulation and data boundaries

Virtual feedback uses the previous committed outputs, not the current waiting step. A linked sensor is high after the configured consecutive output-on scans, and falls on the first sample following de-energization. One-shot external pulses are tied to replay scan number, not a device clock. Stuck-high/low overrides win for the selected input. The named reset scenario uses a fixed simulated trip/reset/start sequence. Replay is bounded to 825 scans. This is a discrete synthetic plant model: no real dynamics, jitter, retentive restart, axis profiles, physical I/O or protocol traffic. Separate testing is needed for any of those.

Browser exports: `motion-graph.json` (editable source), `motion-simulation.st` (body), `motion-neutral-rungs.json` (`neutral-rungs/v1`; graph plus ordered rungs), and `motion-replay.csv` (`scan,ms,before,after,age,in_*,out_*`). The CSV is not the independent native capture format. The Site serves static assets; it does not provide project storage, collaboration or a machine connection. Importing a graph never downloads code to a controller.

The Rockwell workstation tools are separate Node entry points. The planner checks exported rungs against the compiler and maps them to an unverified instruction plan with a proposed tag manifest. A profile check compares workstation declarations and the authorized blank export hash. A future native serializer and re-export reader will need evidence from that exact profile. The capture interface consumes the frozen inputs and workstation readbacks, then hands a CSV to the independent comparator. The browser does not load these tools.

The browser and CLI share the KEYENCE adapter. It uses the same ordered neutral rungs, then emits `motion-kv-list.txt` and a matching device map. KV STUDIO 12.41 converted the synthetic list to editable KV-8000 ladder. The instrumented simulator project inserts the same candidate between staging and readback rungs and keeps the frozen expected results in the independent comparator. The workstation `capture` command reads the completed fixture's device words over loopback Host Link. Its JSON feeds the existing decoder and comparator. See the [KEYENCE reproduction procedure](../motion-studio/native-validation/keyence/README.md).

The separate Windows fixture runner calls the existing list generator and uses UI Automation to create a blank project, insert the ladder through List Edit, convert, save, and run the simulator. It verifies the temporary synthetic project instance and the KEYENCE loopback listener before running the read-only capture and issuing PROGRAM/stop. It invokes the same decoder and comparator used for a manual capture. See the [one-command procedure](../motion-studio/native-validation/keyence/README.md#run-the-frozen-check-with-one-command).

With `-GraphPath`, the runner validates an exported graph and compiles its ordered rungs through the shared KEYENCE adapter. It shares the native insertion and conversion path, then exits after saving the fresh project. The no-argument fixture run uses its own frozen capture program and comparator. See the [graph conversion procedure](../motion-studio/native-validation/keyence/README.md#convert-an-exported-graph-with-one-command).
