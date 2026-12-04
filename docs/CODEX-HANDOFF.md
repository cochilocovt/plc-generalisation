# Codex handoff · GPT-6.2 Sol

Open the GitHub repository `cochilocovt/plc-generalisation` at current `main`. Use the [verification runbook](VERIFICATION.md) for the current gate results and keep new evidence in this repository.

## Current state

- **KEYENCE:** KV STUDIO 12.41 / KV-8000 converted and reopened the synthetic fixture. All 27 simulator observations matched. The graph editor can export the KV list and device map. [KEYENCE workflow](../motion-studio/native-validation/keyence/README.md)
- **Rockwell:** Offline planning and interface checks passed. Native work resumes on a licensed Windows workstation with the authorized blank project export and instruction sample. [Baseline checklist](../motion-studio/native-validation/ROCKWELL-BASELINE.md) · [Workstation handoff](../motion-studio/native-validation/rockwell/README.md)

## Original product brief

> Take over Motion Studio as a product for VEEMAP controls engineers, not a one-off demo. The target workflow is **draw a motion graph → define explicit transitions → replay faults → get readable ST and editable native ladder → verify on the exact vendor profile**. Keep the UI graph-first. Work only in this repository, not AC12/AS12.
>
> Read `AGENTS.md`, `docs/README.md`, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/VERIFICATION.md` and `motion-studio/native-validation/README.md`. Inspect the source and run both Node checks before editing. Treat the frozen expectations as independent acceptance criteria; do not regenerate them to match code.
>
> First tackle the Rockwell native ladder gate. Identify whether a version-pinned Studio 5000 / compatible Echo setup and a blank native routine export are actually available. Do not assume any CPU, firmware, license or vendor support. With an authorized blank native export, implement a minimal adapter from the existing ordered neutral rungs and prove offline import, Studio 5000 verification, and a normalized native re-export. Then capture the five fixture cases in Echo, exactly one measured routine execution per vector, and run the independent comparator. Keep the adapter separate from the generator and label any output unverified until the corresponding gates really pass.
>
> If the IDE, emulator or trustworthy blank export is unavailable, record the missing prerequisite and continue independently: prepare the adapter contract, tag/profile mapping and rejection tests, and the capture harness interface. Use a documented handoff to a licensed Windows workstation. Do not present a manufactured L5X shape as natively tested or connect to a real controller.
>
> Keep separate reports for offline checks, IDE import/verify, and emulator capture. For each claim provide commands, revision, observed outputs and first mismatch if any. Add regression tests and update the decision record and verification runbook. Work through reversible blockers autonomously. Escalate only for a required external asset, ambiguous machine behavior, or actions that require approval.

## Priorities after the first native gate

| Priority | Done when |
|---|---|
| **Rockwell editable export** | Blank known-good component round-trips, generated candidate imports and verifies, normalized re-export preserves instructions/tags, all 27 observations match from an emulator capture. |
| **KEYENCE independently** | Exact KV STUDIO build and CPU are named; editable transfer is proven on a small native example; all frozen vectors captured and compared. Don't assume Rockwell L5X or general external text paste. |
| **VEEMAP usability and graph fit** | An authorized sanitized workbook/sequence is available. Preserve meaningful step and row IDs, identify behavior the spreadsheet omits, and compare authoring/review time plus needed clarifications. No workbook has been inspected for Motion Studio yet. |
| **Emulation maturity** | Add deterministic test cases for delays and jitter, conflicting/bouncing feedback, and restart policy. Separate commanded and actual virtual device state. Add independent tests and present counterexamples by step/scan. |
| **Expanded sequences** | Add reviewed semantics and schema changes for branches, station coordination and modes; ship only after unsupported cases are rejected and existing projects migrate. |

The current app uses synthetic Boolean signals and checked scan semantics. Neither private hosting nor local equivalence is evidence of real-machine readiness. Keep unknowns visible and never import proprietary production logic into the test suite.
