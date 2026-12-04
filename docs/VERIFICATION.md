# Verification and release runbook

## Reproduce the current baseline

From the repository root. Motion Studio needs a browser and no build step; Node 18+ is used for tests.

```sh
node motion-studio/test.js
node motion-studio/native-validation/check.js
node motion-studio/native-validation/rockwell/test.js
node motion-studio/native-validation/keyence/test.js
# Separate historical experiment; Python 3.10+ and a C compiler named cc
python3 -B -m unittest discover -s pilot -v
```

| Evidence | Result at handoff | What it does not show |
|---|---|---|
| Bounded Motion Studio comparisons | 33,824 comparisons across input prefixes through three scans | Arbitrary graph coverage, physical timing, or native compilation |
| Reachability on fixed example | 6,272 one-scan transitions from 196 reachable states | Reachability of all possible custom graphs, or independent target behavior |
| Frozen import acceptance cases | 27 expected observations across 5 cases passed against the three local paths | Import acceptance, vendor compiler success or any actual vendor capture |
| Browser verification | Base example completed in 11 scans. Removing Belt in Feed part faults on scan 9; fault jump highlights that step. Undo restores completion; external pulse configuration persisted over reload. | Comprehensive browser/phone compatibility or safety acceptance |
| Counter research | 4,680 sequences and 18,056 observations matched handwritten Python and compiled C shadow; 5 policy mutations detected. | Execution of generated counter ST or benefit over prose |
| Vendor-native compile or capture | **Not run** | No claim of Rockwell or KEYENCE compatibility |

Counts describe different test sets; do not add them together as independent coverage. Persist the first mismatch and input needed to reproduce it.

## Rockwell evidence

Recorded on 2026-11-26.

| Gate | Result | Evidence |
|---|---|---|
| Offline plan and capture interface | **Passed.** Both baseline checks, 27 offline plan observations, and rejection tests for altered exports, profile drift and invalid capture readbacks. | [Commands, file hashes and results](evidence/rockwell-offline.md) |
| Studio 5000 import, verify and normalized re-export | **Blocked.** No accessible version-pinned IDE or authorized blank L5X was found. | [Workstation and workspace inventory](evidence/rockwell-ide.md) |
| FactoryTalk Logix Echo comparison | **Blocked.** No confirmed compatible Echo setup or independently measured capture. | [Echo prerequisite and capture status](evidence/rockwell-echo.md) |

Continue with the [licensed workstation handoff](../motion-studio/native-validation/rockwell/README.md). Keep the blank and candidate reports scoped to the exact pinned profile, and keep the raw invocation counts and capture separate from the reference.

## KEYENCE evidence

Recorded from 2026-11-26 through 2026-11-28 for KV STUDIO 12.41 and KV-8000.

| Gate | Result | Evidence |
|---|---|---|
| Offline checks and browser workflow | **Passed.** Download matched the IDE candidate. Invalid graph import, missing adapter and replay fault inspection were exercised. | [Offline and browser report](evidence/keyence-offline.md) |
| Editable transfer and IDE conversion | **Passed on the synthetic probe and fixture.** Plain-text list insertion created editable native rungs and the saved fixture reopened and reconverted. | [IDE report](evidence/keyence-ide.md) |
| Simulator fixture | **Passed.** All 27 measured scans over five cases matched. The measured per-case count advanced by one per vector, with 27 total candidate entries. | [Simulator report](evidence/keyence-simulator.md) |
| Local Host Link capture | **Passed.** The CLI rejected the stopped fixture at zero counts, then read 153 words after the run. All 27 scans matched through the decoder and independent comparator. | [Host Link report](evidence/keyence-simulator.md#host-link-command) |
| One-command workstation run | **Passed on the synthetic fixture.** UI Automation converted 226 instructions and started scans. The loopback capture matched all 27 scans and the simulator confirmed PROGRAM/stop. An occupied listener prevented a second launch. | [Workstation test](evidence/keyence-simulator.md#one-command-workstation-test) |
| Generate and insert from a blank project | **Passed.** The same command generated the list, inserted it into a blank KV-8000 project, converted 226 instructions, saved the native project, and matched all 27 captured scans. | [Generation and insertion test](evidence/keyence-simulator.md#one-command-generation-and-insertion-test) |
| Convert an exported graph | **Passed on a new synthetic graph.** `-GraphPath` generated and inserted the list, converted 139 instructions with zero errors and warnings, and saved the native project. Invalid graph input failed before the editor opened. | [Graph conversion test](evidence/keyence-ide.md#exported-graph-conversion) |

See the [KEYENCE procedure](../motion-studio/native-validation/keyence/README.md) for engineer export and reproduction. Apply the same evidence gates to each additional CPU, IDE build and application graph.

## Browser smoke test

1. Open `motion-studio/index.html` in a modern browser or the existing private Site. If using a saved graph, export a backup before choosing **Load example**.
2. Confirm the normal result is 11 scans. In Feed part, turn Belt off. Verify fault at scan 9, with missing Belt/PartPresent reported. Click **Inspect fault** and check highlighted step, sampled inputs and outputs.
3. Undo. Under **Set up simulated feedback**, try a Part Present external pulse at scan 15; it is too late and survives reload. Load the example again. Try stuck low/high and the reset scenario using the intended target. Check that an edit regenerates both logic views.
4. Export and reimport a graph. Inspect the ST body and neutral rung file, and capture CSV. Confirm unsupported data is rejected. Use a disposable graph for QA; browser data is local and is not a shared project record.
5. Import the frozen fixture graph and export the KV list and device map. Check the list hash against the [IDE evidence](evidence/keyence-ide.md) and verify that an invalid graph import leaves the previous export available. The [browser report](evidence/keyence-offline.md#browser-verification) includes a reproducible workflow.

## Release gates

1. **Offline logic:** test against frozen expectations, run browser QA, verify imports and migration, record the exact source revision and runtime checks. For authoring changes include happy path, failure path, undo and reload evidence.
2. **Vendor component:** obtain a blank native baseline from the exact CPU/IDE profile and round-trip it first. Import and verify the native candidate, normalize its native re-export, check tag scopes/types and rung order. Follow the [Rockwell blank-project procedure](../motion-studio/native-validation/rockwell/README.md) for the first vendor profile.
3. **Vendor emulator:** record an independent counted execution and capture per input snapshot. Compare the capture to the fixture, not to another export of the expected CSV. Include software and firmware profile, import and verification logs, candidate and fixture revisions, capture and result. Repeat for every advertised vendor profile. If access, version, entitlement, or scan instrumentation is missing, mark that gate **blocked**.
4. **Machine release:** separate work. Requires qualified controls review, approved I/O mapping and restart/retention semantics, machine acceptance and dedicated safety engineering. Passing the preceding gates does not authorize deployment or certify the machine.

## Private browser publication

GitHub is the source and documentation record. The private browser package consists of `index.html`, `ui.js`, `core.js` and `keyence.js`. Capture the GitHub commit, Site source/build revision, and live publication evidence if publishing. Preserve the existing audience. A docs-only change needs no Site release. Verify the deployed version before claiming it is live. Keep credentials, customer projects and real I/O maps outside browser publication and fixtures. For rollback, use a previously verified private release and keep a separate export of graph data before migration or reset.

## Behavior-to-evidence map

| Behavior to preserve | Evidence location |
|---|---|
| Trip beats Reset; held Start does not restart; fresh Start does | [Local regression](../motion-studio/test.js) and `trip-reset-held-start` |
| Valid fresh feedback wins on the deadline; stale or missing feedback faults | [Frozen fixtures](../motion-studio/native-validation/fixtures.json): `deadline-edge`, `stale-high`, `missing-ack` |
| One transition per scan; outputs use the committed step; an unused coil stays off | `early-edge` and `deadline-edge`, including LampA repeated in two non-consecutive steps |
| Simulation never invents feedback from the active step | Delete Belt or Inspect Lamp in [scenario tests](../motion-studio/test.js); check missing command, response delay, and external pulse |
| Simulation changes do not alter code generation; legacy import stays explicit | [Regression](../motion-studio/test.js) compares compiled rungs with/without feedback and tests v1 migration |
| Capture is rejected if a row is missing or the routine runs more than once | [Comparator self-tests](../motion-studio/native-validation/check.js) inject wrong count, inputs, state and unused output; vendor procedure independently instruments every invocation |

## Troubleshooting

- **Normal replay faults immediately after opening an old custom graph:** v1 migration intentionally does not guess wiring. Configure a response or pulse under **Set up simulated feedback**.
- **A sensor is high but the step times out:** it must rise inside the waiting step. Inspect the previous scan and the start of the wait. Check for a sampled low before the new high.
- **The replay passes, but the PLC editor rejects the file:** neutral rung JSON is not a native editor file. Treat the requested vendor profile as unsupported unless a validated adapter exists.
- **A vendor capture fails at the first changed state:** check that its inputs match, that initialization happened before that case, and that the execution counter reflects actual routine runs. Do not adjust expected values to hide the mismatch.
