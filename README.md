# Jugnu

Jugnu (firefly) is a small, statically typed language with Roman Urdu keywords. Its compiler runs in the browser and shows what happens in every phase.

**Status:** all milestones in `SPEC.md` are built. Every sample in `SPEC.md` gives the same result on the VM and on WebAssembly, with and without optimization. Clicking anything in any panel shows where it is in every other phase.

## Getting started

You need Node.js 22.13 or later, except versions 23 and 25.

```bash
npm install
npm run dev         # start the app
npm test            # all tests
npm run typecheck   # TypeScript check
npm run lint        # ESLint
npm run build       # production build
```

Once a phase has tests, run only those with its folder name, such as `npm test -- lexer`.

## Where things are

- `SPEC.md` defines the language, the compiler and the milestones. Read it first.
- `CLAUDE.md` holds the project rules.
- `src/compiler/` has one folder per phase. Each has a README with its job and owner.
- `docs/report.md` is the technical report, and `docs/demo.md` the demo script with likely questions.
- `tests/programs/` holds whole-program tests.
