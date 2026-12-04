# Repository instructions for Codex

- Read [docs/README.md](docs/README.md), [architecture](docs/ARCHITECTURE.md), [decisions](docs/DECISIONS.md) and [handoff](docs/CODEX-HANDOFF.md) before changing the product.
- This is the separate Motion Studio repository. Do not alter AC12/AS12, reuse another customer project as a fixture, connect to a live PLC, bind physical I/O, generate safety logic, or download to a controller as part of this work.
- Keep the engineer workflow graph-first: draw, choose explicit completion rules, replay, review, export. The validated contract drives deterministic ST and neutral ladder. Do not infer behavior from graph appearance alone or add AI/runtime dependencies without an explicit design decision.
- Preserve stable step identities, schema migration and existing scan semantics unless an approved behavior change calls for a versioned update. Keep simulation inputs separate from code generation, and expected traces separate from the compiler and captured data.
- From repo root run `node motion-studio/test.js` and `node motion-studio/native-validation/check.js`. If counter research changes, run `python3 -B -m unittest discover -s pilot -v` too. For UI edits verify the actual browser workflow, including a failure case.
- Keep offline results, native import/compile, emulator capture, and any hardware evidence separate. An unavailable test is blocked, not passed. Keep neutral rung JSON distinct from vendor-native artifacts. Use synthetic fixtures and verified vendor baselines.
- Preserve private access. Do not publish customer data, proprietary examples, credentials, or unsupported compatibility claims. Before changing sharing or deploying beyond the existing private Site, obtain approval.
- Update the appropriate docs and add a decision record for changes to architecture, defaults, compatibility or validation gates.
