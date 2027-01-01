# Trace

Links one piece of a program through every phase, for click-to-trace.

- **SPEC:** section 9.3
- **Owner:** Member D
- `types.ts` is the contract. The panels of all members depend on it, so agree before changing it.
- `link.ts` links nothing yet. Until it does, build against `tests/support/sampleTraces.ts`.
