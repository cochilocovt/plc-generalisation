# Native import acceptance kit

**Status: 27 offline observations and 27 KV STUDIO simulator observations matched.** The fixture is fictional and deliberately independent of the browser's simulated sensor feedback. Vendor evidence applies to the recorded profile and synthetic project.

## Prepare on any computer

Requires Node 18 or newer. From this directory:

```sh
node check.js
node check.js reference > expected.csv
node check.js compare captured.csv
```

`fixtures.json` defines the test graph and expected results. The self-test verifies the expected values against the graph, neutral ladder, and the local interpreter of emitted ST, and checks that the comparator rejects wrong inputs, outputs, execution counts and missing/extra records. Copy the inner `graph` object as a JSON file to inspect the generated logic in Motion Studio.

## Rockwell gate

Use the [Rockwell baseline export checklist](ROCKWELL-BASELINE.md) to collect the instruction and branch forms in one offline workstation session. The [Rockwell ladder handoff](rockwell/README.md) contains the proposed instruction and tag mapping, offline check commands, and the workstation procedure for the blank round-trip, candidate verification and independent Echo capture. Run the fallback regressions from this directory with `node rockwell/test.js`. The [verification runbook](../../docs/VERIFICATION.md#rockwell-evidence) tracks the three gate results.

## KEYENCE gate (separate)

The [KEYENCE procedure](keyence/README.md) covers the tested KV STUDIO 12.41 / KV-8000 profile, saved native projects, and 27 measured observations. For any other version or model, start with a tiny known-good offline ladder sample and recheck the handoff and device notation. [KEYENCE List Editor FAQ](https://www.keyence.com/support/user/controls/faq/answer.jsp?faq_id=91083)
