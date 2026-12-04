# Milestone 1: a behavior contract that changes the generated program

This is the first executable step after the [four-paper review](../README.md). The earlier `counter-contract.v0.json` was illustrative and `lab.py` did not read it. This version reads a **separate, deliberately narrow v1 contract** and emits a reviewable IEC-style ST routine body, separately compiled C shadow code, a scan-by-scan fixture CSV, and an evidence receipt. No model, vendor API, PLC, network I/O, or physical outputs are involved.

## Try it

From the repo root (Python 3.10+ and a Linux C compiler named `cc`):

```sh
python3 -B -m unittest discover -s pilot -v
python3 -B pilot/run.py --mutations --output /tmp/plc-counter-review
```

Choose a new output directory each time. The command rejects missing or unrecognized fields, duplicate keys, unsupported enum values, and non-synthetic scope. It exits 1 when the generated C shadow disagrees with a frozen expectation, and 2 on invalid input or tool error. The ST emitter is deterministic and not an ST compiler.

### What changed when we changed one requirement?

[The baseline contract](counter.contract.json) gives reset priority over a newly rising event. Copy it, change `revision` to `counter-r02` and `priority` to `["count","reset"]`, then run with `--contract <your-copy> --output <new-directory>`.

| One productive scan from fresh state | Reset first (expected) | Count first (changed contract) |
|---|---:|---:|
| Event goes high and reset is also high | Total = 0 | Total = 1 |

One explicit contract field changes the generated ST branch order and compiled shadow behavior. The verifier rejects the changed version against the frozen requirements, reports a minimal one-scan counterexample, and finds 1,337 disagreeing sequences in the bounded comparison. That is the proposed handoff in miniature: an engineer can review a specific policy and see exactly which acceptance result changes.

## What ran

- All five original independently specified named traces passed. A compiled C shadow generated from the baseline matched the separate handwritten Python reference on **all 4,680 sequences of one to four scans**, covering 18,056 post-scan observations and all eight input combinations at each position. The named saturation trace also extends beyond that exhaustive bound.
- The named traces detected all five deliberate policy changes: level triggering, event priority, gated history, wrap, and skipping an initially high sample.
- [Baseline receipt](baseline/evidence.json) · [Generated ST review body](baseline/counter.routine.st) · [Frozen CSV for vendor runs](baseline/vendor-trace-inputs.csv).
- This does **not** prove that the ST itself compiles or behaves correctly in a vendor environment, that these cases cover a real machine, or that structured input beats equally complete prose. The two outputs share the validated contract and the emitters are separate; only C was compiled. The bounded comparison is not a proof for all time.

## Handoff for the two vendor simulators

| Target | Start with | Record before comparing |
|---|---|---|
| Rockwell | Blank Studio 5000 project for an installed and activated matching FactoryTalk Logix Echo profile. Rockwell documents [CompactLogix 5380 emulation](https://www.rockwellautomation.com/en-pl/docs/studio-5000-logix-designer/38-01/contents-ditamap/studio-5000-logix-designer/emulated-controller.html) in Logix Designer v36 and later. The actual available profile and activation have not been checked here. | Editor build, emulator/build, firmware profile, routine verification and simulation scheduling |
| KEYENCE | Blank KV STUDIO simulator project for a confirmed CPU and version. Check the [KV-8000 programming manual index](https://www.keyence.com/support/user/controls/plc/manual/building/) or [KV-X manuals](https://www.keyence.com/support/user/controls/kv-x/manual/) for the selected target. Do not assume the same tag declaration or test-injection workflow. | KV STUDIO build, CPU, simulator mode, routine verification and simulation scheduling |

1. Declare **internal** BOOLs `EventIn`, `ResetReq`, `Productive`, `PreviousEvent`, `SeenScan` and an integer `Total`. Use a fresh simulator-only project without connected I/O, networks, or physical equipment. Review any dialect adaptation and record what changed. A green compile is only a prerequisite.
2. Before each case, initialize `Total=0`, `PreviousEvent=FALSE`, and `SeenScan=FALSE`. For each input row, write the entire fixture snapshot, arrange exactly one routine invocation, and observe `Total` **after** that invocation. Use an explicit test harness or simulator stepping. Do not infer a scan boundary from the speed of UI clicks. If one-call scheduling or post-call sampling cannot be verified, mark the run blocked.
3. Capture a separate CSV per target with header `case,scan,observed_total`. Run `python3 pilot/check_vendor_trace.py <observations.csv>`. It rejects malformed or duplicate rows and reports missing, extra, and disagreeing observations. This compare tool does not connect to a simulator; its own tests use synthetic CSVs.
4. Save the project version, fixture revision, compile result, compare receipt and any counterexample, separately for the two tools. Do not call it cross-vendor validated if either run is missing.

**Decision after this milestone:** run that one pilot in both vendor simulators before generalizing the compiler or training a model. In parallel, one sanitized VEEMAP Excel sequence can test whether a familiar motion-chart view can retain row IDs and capture missing transition semantics without costly re-entry. That is an authoring test, not a reason to combine repositories. The existing workbook was not used in this pilot.
