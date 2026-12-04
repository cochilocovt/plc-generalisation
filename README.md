# Structured intent for cross-vendor PLC development

**Project handoff:** Start with the [product documentation](docs/README.md), [decision record](docs/DECISIONS.md), or [copy-ready Codex handoff](docs/CODEX-HANDOFF.md). The research and counter experiment below are retained as background, not prerequisites for using Motion Studio.

**Research decision, 25 November 2026:** Use Structured Text (ST) as a reference when an engineer already has approved logic. For greenfield work, use an engineer-approved, structured behavior contract as the source of truth. Generate a small portable ST subset from that contract; adapt and verify it separately in each vendor toolchain. The contract can look like a motion chart or transition table to the engineer and serialize to JSON for the tools. Engineers do not need to write JSON or implement the PLC program first.

**Executable follow-up:** [Contract-to-code pilot](pilot/README.md). The v1 contract now drives generation and an offline compiled check; vendor runs are still pending.

**Graph-first engineering tool:** [Motion Studio](motion-studio/README.md) provides a motion-chart editor, fault replay, ST, neutral ladder and a KV List Editor export. The synthetic fixture converted in KV STUDIO 12.41 for KV-8000 and matched all 27 simulator observations. The Rockwell native gate awaits a pinned workstation and vendor export. [Verification runbook](docs/VERIFICATION.md)

## Why this is worth building

There are three different jobs hiding in “use ST as input”:

| Starting point | Job | Where precision comes from |
|---|---|---|
| Existing, approved source ST | **Port**: preserve the behavior of a known routine on a second platform. | Source project, vendor and version, declarations, task configuration, assumed I/O, and independent traces. ST is good input here. |
| Partial ST skeleton or example | **Complete**: fill in code around a known interface. | ST fixes names and structure. A separate behavior contract specifies what still needs to be built and how to test it. |
| New machine or new feature | **Specify**: decide what should happen. | Explicit states, transitions, priorities, time, restart policy and expected results. Asking for finished ST first largely moves the original work onto the engineer. |

ST makes an **implementation** precise. Code can faithfully encode the wrong interpretation, and a routine alone may not reveal startup, retained state, task scheduling, or external I/O assumptions. An approved reference is authoritative only for behavior the engineer intends to preserve. If the contract and existing code disagree, surface the disagreement; do not automatically choose one or copy a legacy defect.

### Proposed workflow

```mermaid
flowchart TD
    A["New work: motion chart, I/O list, requirements"] --> B["Draft structured behavior contract"]
    E["Port: approved ST plus project and task context"] --> B
    B --> C{"Engineer approves semantics and resolves unknowns"}
    C -->|"Approved subset"| D["Deterministic portable ST generation"]
    C --> F["Independent expected scan traces and properties"]
    D --> G["Rockwell: reviewed L5X component"]
    D --> H["KEYENCE: reviewed ST plus variable mapping"]
    F --> G
    F --> H
    G --> I["Studio 5000 compile and simulated trace"]
    H --> J["KV STUDIO compile and simulated trace"]
    I --> K["Compare against expected behavior and each other"]
    J --> K
    K --> L["Engineer reviews evidence; no automatic deployment"]
```

### What the contract must say

- **Identity and authority:** contract revision, provenance for each requirement, target profiles, approved interfaces, and explicit unresolved items.
- **State and I/O:** typed variables, units, ranges, enums, initial values, retention and restart semantics. Keep physical addresses and hardware mappings separate.
- **Execution:** task period/model and call order, input sampling and output observation assumptions, one or multiple transitions per scan, simultaneous-event priority, level versus edge, timer and overflow behavior. Document asynchronous inputs and timing tolerances for each actual target.
- **Behavior:** state/transition rows, guards, assignments, output defaults, fault/reset/mode rules, timeout paths and what happens when no transition applies. A timed chart is a useful editor, but it cannot replace those conditions.
- **Evidence:** link requirement IDs to test vectors and invariants. Distinguish approved requirements, assumptions, and open questions. Unresolved required fields block generation; unsupported behavior must be rejected rather than silently emulated.

For an MVP, start with BOOLs, bounded integers, ordered transitions, and explicit scan memory. Limit deterministic generation to that subset. Use the LLM to extract a draft contract from documents, point out gaps, and explain test failures. Lock approved requirements and independent expected traces; a repair loop must not change either without review. Don't introduce fine-tuning before you have measured where the simple approach fails.

## What the four supplied papers actually show

The links below open the original publications.

| Paper | Method and reported result | Design implication and evidence limit |
|---|---|---|
| [LLM4PLC, Fakih et al., ICSE-SEIP 2024](https://doi.org/10.1145/3639477.3639743), §§4–6 | User-guided pipeline with grammar/compiler feedback and nuXmv for modeled properties. The abstract reports generation success improving from 47% to 72%; §6.1 reports 72.5% compilation pass for the final Code Llama 34B setup on the 40-file test. The separate HighBay case was tested on a Siemens-based physical lab testbed. | Keep deterministic feedback and human review. The compile metric and the HighBay demonstration are different evidence; neither establishes cross-vendor equivalence or compares input forms. |
| [Agents4PLC, Liu et al., v2](https://arxiv.org/abs/2410.14209v2), §IV/Table III | Combines retrieval, generation/repair, compiler feedback and formal checking. Benchmark: 16 easy and 7 medium tasks, with natural-language requirements, skeletons and properties. GPT-4o in their framework compiled 16/16 and 7/7, but the paper's verification-based pass metric was 8/16 and 2/7. | Treat compile, ability to construct/check a model, and actual property pass as distinct gates. Results depend on the properties and modeling assumptions; even a passing property set is not full behavioral or safety assurance. |
| [Training LLMs for Generating IEC 61131-3 Structured Text with Online Feedback, Haag et al., v3](https://arxiv.org/abs/2410.22159v3), §IV/Fig. 3 | Iterative DPO using compiler and semantic LLM feedback on OSCAT and converted APPS-derived material. Reports roughly 70% compile, roughly 45% peak semantic correctness, and roughly 39% joint success. Semantic evaluation used GPT-4, not runtime traces. | Training and compiler feedback help syntax, but a model judge is not an acceptance test. Prioritize independent tests before training. |
| [STARK, Saha et al., ISEC 2026](https://doi.org/10.1145/3796563.3796575), §§2–4/Tables 1 and 3 | Curated knowledge, dynamic examples and complexity-aware retrieval for natural-language-to-ST. Table 3 reports functional correctness of 71.1% easy, 63.2% medium, 21.1% difficult. Expert evaluation compares with a gold ST reference; the scaled LLM comparison is for syntax, not a semantic oracle. | Versioned working examples are valuable. Do not confuse reference similarity or paper-specific functional ratings with execution on the target. Complex work needs a stronger contract and tougher gates. |

These figures are **not comparable scores**. The test corpora, tasks, toolchains and pass criteria differ. None of these four establishes that replacing prose with ST input improves fidelity when the input conveys the same requirements. The prior VEEMAP research conversation already proposed vendor adapters and verification. The contribution here is choosing and testing the source of engineering intent, not claiming an original code-generation technique. Related [AutoPLC](https://arxiv.org/html/2412.02410v2) generates vendor-aware ST from natural-language requirements; that addresses dialect grounding rather than showing that finished source ST should replace requirements.

## Offline pilot: count completed events, do not control a machine

Use a synthetic production counter. It reads three mocked booleans (event, reset, productive mode) and updates a software count only. No physical outputs, industrial networking, or vendor dependencies.

**Ambiguous request:** “Count completed events in production, reset on request, and cap at three.” Does a held input count multiple times? Does reset win if it coincides with an event? If an event goes high outside production and stays high into production, is it counted? Does an already-high input at startup count? An ST routine could choose any of these policies and still compile.

| ID | Approved behavior in the toy example |
|---|---|
| R01 | Sample once per abstract scan. Count a rising event only in productive mode. |
| R02 | Reset is level-sensitive and dominates a coincident event. |
| R03 | Refresh previous-event memory on **every** scan, including reset and out of production. No deferred edge on mode change. |
| R04 | Start with total zero and previous-event false; a high first sample counts if otherwise eligible. |
| R05 | Saturate at three. Observe the total after each scan. |

**Portable ST sketch for the test fixture only.** Declarations and persistence are intentionally left to explicit profiles. This was not compiled in a vendor IDE.

```iecst
EventRise := EventIn AND NOT PreviousEvent;
IF ResetReq THEN
    Total := 0;
ELSIF Productive AND EventRise AND (Total < 3) THEN
    Total := Total + 1;
END_IF;
PreviousEvent := EventIn;
```

### Result reproduced locally
[Example machine-readable contract](counter-contract.v0.json). It is a draft interchange example, not a parser or code-generator input yet.

`python3 lab.py --verbose`

| Candidate | Held input T01 | Reset wins T02 | No deferred edge T03 | Saturation T04 | Startup T05 |
|---|---|---|---|---|---|
| Reference | pass | pass | pass | pass | pass |
| Level instead of edge | **fail** | **fail** | **fail** | pass | pass |
| Event takes priority | pass | **fail** | pass | pass | pass |
| Update edge history only in production, outside reset | pass | **fail** | **fail** | pass | pass |
| Wrap instead of saturate | pass | pass | pass | **fail** | pass |

Five trace fixtures pass the Python reference; all four deliberately introduced defects are caught. Example: holding the input in scans 1 and 2 yields `[1,1,1,2]` in the reference versus `[1,2,2,3]` for the level-sensitive candidate. This verifies the trace harness on a toy case. It **does not** measure an LLM accuracy uplift, parse or execute the ST sketch, validate vendor timing, or verify any live PLC.

## How to test whether the idea beats prose

1. Freeze a benchmark of initially 12 paired, non-safety tasks. Include edge and counter behavior, timer boundary, reset priority, restart retention, simultaneous events, invalid inputs and mode transitions. Add harder tasks after measuring whether the first set discriminates. Start with synthetic or sanitized cases; hold out variants by task family.
2. For each task, have a controls engineer author gold requirements and hidden traces before seeing any generation. Create paired renderings conveying the **same facts**: A) full prose, B) approved transition/decision table serialized to a typed contract and C) partial ST skeleton plus the **same** behavior facts. If one input form supplies a fact others omit, score that separately as a missing-information diagnostic, not a format effect.
3. Same model/version, target profile, retrieval context, iteration budget and evaluation budget for all three. Save prompts and code revisions. Run multiple independent attempts, randomize order, and blind reviewers to the arm where practical. Evaluate deterministic generation separately as an engineering baseline. Test **approved complete ST → second vendor** on its own migration track; providing reference code is an unfair advantage in greenfield generation.
4. Primary metric: proportion of held-out tasks that pass **all** mandatory behavior traces in **both** target environments within budget. Also report compile rate, unsupported/abstained rate, property coverage, unexpected outputs, first-pass success, correction time, and total engineer minutes including authoring and review. Show raw paired counts and uncertainty; 12 tasks are directional evidence, not a production claim. Require that missing safety- or behavior-critical parameters are flagged, never guessed.
5. Go/no-go: prefer the format that produces more correct tasks with less total engineering time. Even a real accuracy improvement is not useful if authoring the specification costs as much as doing the implementation. Any target disagreement or unresolved critical requirement blocks handoff. Do not treat one simulator agreeing with the other as sufficient if both may be wrong.

## Vendor bridges and release boundaries

- **Rockwell:** use the [Logix ST Programming Manual](https://literature.rockwellautomation.com/idc/groups/literature/documents/pm/1756-pm007_-en-p.pdf) and [Import/Export reference](https://literature.rockwellautomation.com/idc/groups/literature/documents/rm/1756-rm014_-en-p.pdf). Start with a vendor-exported blank routine/component and declared test tags; generate/edit only the test component and verify the round trip and project diff in the pinned Studio 5000 version. L5X is interchange, not an execution guarantee. Pin firmware/emulator compatibility and availability before claiming a simulator run.
- **KEYENCE:** the [KV-8000 ST manual index](https://www.keyence.com/support/user/controls/plc/manual/building/) and [KV-X manual index](https://www.keyence.com/support/user/controls/kv-x/manual/) are separate. Confirm the actual CPU, KV STUDIO version, instruction support, variable scopes, retain settings, and simulator capabilities. Begin with a supported human-reviewed ST and variable-entry workflow. No unsupported project-format automation or assumption of identical import capabilities.
- **In both**: capture exact scan/test scheduling and observable points. Match event sequences, expected observations and any allowed timing tolerance, not just final values. Compiler pass is necessary but not sufficient. If a model checker is added, document the abstraction, assumptions, which properties were checked, and counterexamples. It cannot establish physical safety.
- **Out of scope for the original counter study**: modifying customer projects, ladder generation, motion, safety logic, live network access, PLC downloads, and auto-deploy. Motion Studio later added neutral ladder and a separate synthetic KV-8000 verification path. Intended target code requires controls-engineer review and testing. This research repo is independent of AC12.

**First usable milestone:** put one sanitized software-only counter (like this one) through both vendor tools with the same frozen trace fixtures. Only then run the 12-task comparison. This avoids spending time on a bespoke compiler or model training before the approach has earned it.
