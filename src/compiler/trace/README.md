# Trace

Links one piece of a program through every phase, for click-to-trace.

- **SPEC:** section 9.3
- `types.ts` is the contract. Every panel depends on it, so change it with care.
- `link.ts` finds the trace, and `explainRemovals.ts` says why an instruction is gone. `formatRemoval` in the message catalog writes the reason in both languages.
- `tests/support/sampleTraces.ts` has ready-made traces for testing a panel.
