# Rockwell baseline export checklist

The first native input is **one small, known-good routine exported by Studio 5000 from a blank standard offline project**. An empty routine gives the envelope but not the branch or instruction encodings. Use new synthetic internal tags only; no physical I/O, machine project, safety task or controller connection. Record the exact Studio 5000 build, controller catalog and firmware, tag scope, routine export type and Echo build (if installed). Keep the original vendor export unchanged alongside its provenance and retain a separate re-export after offline import and verification.

## Include these forms in the same sample

| Need in the neutral compiler | Native form to include and verify |
|---|---|
| Boolean conditions | XIC/XIO in series, then two parallel paths feeding a single OTE |
| Numeric comparisons and assignments | EQ and GE guards; ordered MOVE and ADD, with internal signed DINTs (include a signed literal) |
| Unused output | A deliberate false rung feeding an OTE; verify the coil stays false even if the preceding fixture setup made its bit true |
| One transition per scan | A scratch BOOL cleared at entry, then guarded OTL for a taken transition; include OTL/OTU examples using only that scratch bit |
| Explicit edge history | A final rung sampling an input BOOL with a contact and OTE, after the output logic |
| Portable instruction spelling | Record the mnemonics and branch form **the editor actually exports** for that version; do not derive L5X syntax from the instruction names |

Keep numeric writes separate from Boolean ones: v38 [MOVE operand documentation](https://www.rockwellautomation.com/en-us/docs/studio-5000-logix-designer/38-01/contents-ditamap/instruction-set/move-logical-instructions/move--move-.html) does not list BOOL. Preserve explicit end-of-routine history; [ONS prescan](https://www.rockwellautomation.com/en-us/docs/studio-5000-logix-designer/38-01/contents-ditamap/instruction-set/bit-instructions1/one-shot--ons-1.html) sets its storage bit true, so substituting ONS can change the first sampled Start-high behavior. Distinguish controller prescan and initialization from the first counted fixture execution. Treat restart behavior as a separate test.

If using the Echo Download pane for an ACD, the [Echo guide](https://literature.rockwellautomation.com/idc/groups/literature/documents/gr/9310-gr001_-en-p.pdf#page=16) specifies Logix Designer on the same computer as Echo. Confirm licenses, matching versions, and a selected **emulated** controller before scheduling a run.

## Evidence boundary

These are provisional mappings and a collection checklist, not an adapter, an L5X export, or evidence of native compatibility. After the baseline round-trip, use a separate blank project for the candidate and record import/verify, re-export, and exact fixture outcomes per the [native acceptance procedure](README.md). Reject unsupported operators and operand types instead of coercing them. Keep source graph, emitted candidate, official sample and captured trace separate.
