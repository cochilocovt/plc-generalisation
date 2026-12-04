# Rockwell ladder handoff

The offline planner produces an **unverified** instruction plan with no selected vendor profile. Studio 5000 import, verification and native re-export are [blocked](../../../docs/evidence/rockwell-ide.md). Echo capture is [blocked](../../../docs/evidence/rockwell-echo.md). The [offline report](../../../docs/evidence/rockwell-offline.md) records the tested source and results.

## Prepare the adapter input

From the repository root on Node 18 or newer:

```powershell
node motion-studio/native-validation/rockwell/test.js
node motion-studio/native-validation/rockwell/plan.js
node motion-studio/native-validation/rockwell/plan.js motion-neutral-rungs.json
```

The second command plans the frozen synthetic graph. The third accepts an **Export rung JSON** download from Motion Studio. The planner validates the graph and requires each supplied rung to match the current compiler in order, including branches, contacts, actions and coil flags. It reports the first differing rung. A changed graph needs a fresh export from the same compiler revision.

`rockwell-ladder-plan/v1` is JSON with `status: "unverified"`, `profile: null`, a tag manifest and ordered rungs. Each rung records its neutral `source`, parallel `paths` of series instructions, and ordered `actions`. Every instruction has an `op` and its ordered `args`. The planner has no L5X serializer. Use the native procedure below to add one for the observed profile.

| Neutral construct | Proposed lowering for the first profile |
|---|---|
| Boolean contact equal to true or false | `XIC` or `XIO` of the mapped tag |
| DINT equality and greater-or-equal | `EQ` and `GE` plan keys |
| DINT assignment or increment | `MOVE` or `ADD`, destination last |
| Conditional write of `Advanced` | `OTL` to set, `OTU` to clear. Preserve the ordered writes on each rung. |
| Every output, including an unused output | One `OTE`, with OR branches combined before it. For `[]` use `AFI` ahead of the coil. |
| Unconditional rung `[[]]` | Empty series guard, with ordered actions |
| Final edge-history copy | One `XIC(input)` then `OTE(history)` per remembered bit, after the output rungs |

The plan keys `EQ`, `GE` and `MOVE` use Rockwell's v36+ spellings. Earlier builds use `EQU`, `GEQ` and `MOV`. Select serialization spellings from the pinned build and confirm them against a native probe. This spelling change supplies no CPU, runtime or file-format compatibility evidence. [Rockwell instruction mnemonic table](https://www.rockwellautomation.com/en-il/docs/studio-5000-logix-designer/38-01/contents-ditamap/instruction-set/updated-instruction-mnemonics.html)

The proposed binding is `MS_<symbol>` in one dedicated program. Inputs, outputs, `Advanced` and `Prev*` are base `BOOL` tags. `Step`, `Age`, `NextStep` and `NextAge` are signed `DINT`. The manifest identifies the intended scope and role of each tag. Verify all names and bindings in the pinned IDE. Reject case-insensitive name collisions, aliases, I/O addresses, scope or type drift, and import-time remapping before accepting a candidate. Keep the symbolic mapping in the report so a capture can resolve the exact observed tags.

## Pin the workstation profile

Use a licensed Windows workstation and an authorized, freshly created synthetic project. Record licensing availability without recording activation keys. Check the exact controller catalog and revision against the installed Echo build and firmware package and the relevant Rockwell compatibility documentation. Also record the Windows build, Logix edition, import/export revision as recorded by the native file, task and program names, and how the capture driver accesses the synthetic tags. [Rockwell Product Compatibility and Download Center](https://compatibility.rockwellautomation.com/pages/search.aspx?q=FactoryTalk+Logix+Echo)

Maintain separate `pinned.json` and `observed.json` files. Copy values into the latter from the running tools, project properties and export evidence. Both use schema `rockwell-profile/v1` and the following fields.

| Object | Required string fields |
|---|---|
| `studio5000` | `build` exact IDE version/build, `catalog` exact project controller catalog, `projectRevision` exact project controller revision, `program` and `routine` exact names, `blankSha256` lowercase SHA-256 of the unmodified native blank export |
| `echo` | `build` exact Echo version/build, `catalog` observed virtual controller catalog, `firmware` full installed firmware package version for that controller. The IDE gate can run before this section is available. |

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath blank.L5X
node motion-studio/native-validation/rockwell/profile.js ide pinned.json observed.json blank.L5X
node motion-studio/native-validation/rockwell/profile.js echo pinned.json observed.json blank.L5X
```

The checker compares declared fields and hashes the supplied file. The workstation record establishes license, compatibility, export provenance and native verification independently. Stop the affected gate on a missing field or mismatch.

## Prove editable import and re-export in Studio 5000

1. In an offline blank project for the selected catalog and revision, create a standard ladder routine and export it with Studio 5000. Record the menu actions, IDE build, project/routine identifiers, export options, file hash and provenance. In another blank same-profile project, import the original component and use the IDE's verification command. Open it in the ladder editor, confirm it is editable, and re-export it. Keep both files and the verification results. [Rockwell import/export help](https://www.rockwellautomation.com/en-us/docs/studio-5000-logix-designer/38-01/contents-ditamap/studio-5000-logix-designer/import-and-export.html)
2. Export a tiny IDE-authored probe containing the tag declarations and rung forms in the [baseline checklist](../ROCKWELL-BASELINE.md). A known-good routine containing those forms can supply both the baseline round-trip and the serialization probe. Implement the serializer and native re-export reader downstream of `plan.js`, scoped to this profile. Keep the generated candidate labeled unverified.
3. Import the candidate offline into a clean project on the same profile, review the mappings and verify the routine and project. Record the exact actions and outputs, including warnings and how each was resolved. Confirm rungs are editable in the ladder editor. Re-export natively and normalize only proven cosmetic differences such as XML formatting and IDE-generated timestamps. Compare against the plan for routine type/name, tag bindings, rung order, series/parallel structure, instruction and argument order, and tag scope/type. Record the first mismatch by rung and operand or by tag. Reject unknown native constructs during normalization.
4. Keep the untouched blank, blank re-export, probe, candidate, candidate re-export and normalized comparison with their hashes. Record the source revision and exact profile alongside the IDE output. The current workstation status is in the [IDE report](../../../docs/evidence/rockwell-ide.md).

## Capture exactly one invocation per vector in Echo

Run the verified synthetic project on the pinned **virtual** controller only. Keep the verified routine intact. Validate a single call path with the workstation's cross-reference and an independent invocation counter. One possible capture-only wrapper gates the sole routine call by a single outstanding request and increments a dedicated counter on each completed call in that same wrapper path. The test must detect a pre-existing increment and a duplicated call. A counter tied to the command number or updated separately from the routine call cannot supply that evidence. CoSimulation and tag exchange are documented mechanisms to investigate on the licensed workstation. [FactoryTalk Logix Echo Getting Results Guide](https://literature.rockwellautomation.com/idc/groups/literature/documents/gr/9310-gr001_-en-p.pdf)

1. Before each case, hold the routine quiescent, complete any prescan, and initialize `Step`, `Age`, `PrevStart`, `PrevAck` and the measured counter to zero. Read all five values back before staging the first vector.
2. While the routine is quiescent, stage all four input bits, including lows. Execute once with the vector held stable for the entire invocation. Read the counter before and after, latch sampled inputs and post-scan state/outputs before any subsequent invocation, and hold quiescence between requests. Demonstrate with a dry run that no request gives zero executions and one request gives one execution. Show that a duplicate execution is detected. Stop and preserve the raw measurements on an extra or missing call, a changing input or a fault in the instrumentation.
3. Implement the workstation driver for `captureFixture(driver)` in [capture.js](capture.js). It supplies these methods, which may return promises.

   | Method | Required measured response |
   |---|---|
   | `resetCase(caseId)` | `{execution_count, Step, Age, PrevStart, PrevAck}`, all numeric zero |
   | `runVector(caseId, scan, inputs)` | `{beforeCount, afterCount, inputs, state, outputs}`. `inputs` is the snapshot of `Start, Ack, Trip, Reset`. `state` contains observed `Step, Age`. `outputs` contains observed `LampA, LampB, UnusedLamp`. Bits are numeric 0/1. Counts and signed state are numbers. |

   Driver inputs and readbacks use logical names. Resolve them through the plan's tag manifest. The interface sends a complete input vector for each of the 27 scans and checks count continuity and each sampled bit. It returns a CSV string after a complete run. Record the raw observations and exact transport commands independently, including the first failing row if the interface throws. No Echo driver is included in this repository.

4. Save the returned string as UTF-8 `captured.csv`. Keep it separate from the frozen reference and compare from the repository root.

   ```js
   const {writeFile} = require('node:fs/promises');
   const {captureFixture} = require('./motion-studio/native-validation/rockwell/capture');

   async function recordCapture(driver) {
     const csv = await captureFixture(driver);
     await writeFile('captured.csv', csv, {encoding: 'utf8', flag: 'wx'});
   }
   ```

   ```powershell
   node motion-studio/native-validation/check.js reference | Set-Content -Encoding utf8 expected.csv
   node motion-studio/native-validation/check.js compare captured.csv
   ```

5. Record the driver revision, pinned profile, candidate and fixture hashes, dry-run evidence, raw readbacks, capture hash, comparison output and first mismatch if any. A passing capture has 27 rows across five cases and one measured invocation per vector. The current workstation status is in the [Echo report](../../../docs/evidence/rockwell-echo.md).
