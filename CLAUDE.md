# Jugnu compiler

Jugnu is a statically typed language with Roman Urdu keywords. Its compiler runs entirely in the browser and shows every compiler phase. This is a university project by a team of five students.

**Read `SPEC.md` before changing compiler behaviour.** It defines the grammar, types, error codes, data contracts and milestones. If the code and `SPEC.md` disagree, `SPEC.md` is right. If `SPEC.md` is unclear or wrong, stop and ask. Do not guess.

## Stack

- TypeScript in strict mode
- React and Vite for the UI, Monaco for the editor
- Vitest for tests, ESLint for linting
- No backend server

## Commands

Set these up in `package.json` during M0 and keep the names stable.

```bash
npm run dev         # start the app
npm test            # all tests
npm run typecheck   # TypeScript check
npm run lint        # ESLint
npm run build       # production build
```

Run one phase's tests with `npm test -- lexer` (or `parser`, `semantic` and so on).

## Folder structure

```
src/
  compiler/
    shared/        types.ts: data contracts from SPEC section 7
    diagnostics/   error catalog in Roman Urdu and English
    lexer/
    parser/
    semantic/      includes the symbol table
    ir/
    optimizer/     one file per pass
    codegen/vm/
    codegen/wasm/
    index.ts       compile(source): runs every phase
  runtime/         VM, WebAssembly host functions, formatValue
  worker/          runs user programs away from the UI
  ui/              React components, one folder per panel
tests/
  programs/        name.jugnu with name.out, name.err or both
```

## Hard rules

1. **Write the compiler by hand.** Do not add parser generators, lexer libraries, compiler frameworks or WebAssembly assemblers. Libraries are fine for the UI and for testing.
2. **Never run user programs with `eval`, `new Function`, or by translating them to JavaScript.** They run on our VM or as WebAssembly that we generate.
3. **Keep the compiler separate from the UI.** Nothing in `src/compiler` or `src/runtime` may import from `src/ui` or use the DOM.
4. **Never throw for user mistakes.** Return a `Diagnostic` with a code from SPEC section 6. Throw only for bugs in the compiler itself.
5. **Never write message text in compiler code.** Add it to the catalog in both languages.
6. **Keep the trace intact.** Every AST node has a span, every IR instruction has `origins`, and every bytecode instruction has its IR `id`. Optimizer passes must carry `origins` forward, because click-to-trace depends on them.
7. **Do not change `shared/types.ts` without asking.** All five members depend on it.
8. **No `any`.** Use a `switch` with an exhaustive check for AST nodes and IR instructions.
9. **Never weaken or delete a test to make it pass.** Fix the code, or ask if the test looks wrong.

## How to work

1. Say which SPEC section and milestone the task belongs to.
2. For anything larger than a small fix, give a short plan and wait for approval.
3. Write or update tests first.
4. Make the smallest change that works. Stay inside the phase you were asked to change.
5. Run typecheck, lint and tests. Report real results, including failures.
6. Finish with a short explanation (see below).

Do not build features from a later milestone early. Ask before adding any dependency.

## Explain the work

The students must defend this project in a viva. After each meaningful change, explain in plain language:

- what changed and which compiler concept it uses
- why this approach was chosen over the obvious alternative
- one question an examiner might ask about it

Prefer clear code over clever code. Comment on *why*, not *what*. If a student asks to write something themselves, guide them instead of writing it for them.

## Definition of done

- Behaviour matches `SPEC.md`
- New behaviour has tests, including at least one failure case
- New errors have a code, both languages and a test
- Typecheck, lint and all tests pass
- From M3 onward, the VM and WebAssembly agree with and without optimization
- UI changes work by keyboard, in both themes and on a narrow screen

## Common mistakes

- Jugnu's `number` is a 32-bit whole number, unlike TypeScript's `number`. It must wrap at 32 bits. Use `Math.imul` for multiplication and `| 0` for the rest, in both the VM and constant folding.
- Integer division truncates toward zero. Do not use `Math.floor`.
- `or` is not a spelling of `aur`. It is an ordinary identifier.
- `nahi x == y` means `nahi (x == y)`.
- `choro` in a `phirse` loop goes to the update step, not straight to the condition.
- Dead code elimination must keep anything that could raise a runtime error, such as an array read or an integer division.
- `decimal` values print with a decimal point: `4.0`, not `4`.

## Git

- Pushing directly to `main` is allowed once typecheck, lint and all tests pass
- Branches are optional. If you use one, keep it to one task: `lexer/keyword-aliases`, `optimizer/constant-folding`
- Small commits that say what changed and why
- Every pull request is reviewed by a member who did not write it
- Each member commits from their own account
