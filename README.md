# Jugnu

Jugnu (firefly) is a small, statically typed language with Roman Urdu keywords. Its compiler runs in the browser and shows what happens in every phase.

**Status:** milestone M1 (thin slice). `bolo(2 + 3);` goes through every phase and prints `5` on the VM. Only `bolo`, whole numbers and `+` work so far.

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
- `tests/programs/` holds whole-program tests.
