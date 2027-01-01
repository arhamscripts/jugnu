# Jugnu

**A compiler that shows its work, for a language with Roman Urdu keywords.**

Jugnu (firefly) is a small, statically typed programming language. Its keywords are words that Urdu speakers already type every day: `rakho` declares a variable, `agar` means if, and `bolo` prints. Its compiler runs entirely in the browser and shows the result of every phase, from the first token to the finished WebAssembly.

![The Jugnu page: code on the left, and the control flow graph of the same program on the right. The loop condition is highlighted in both.](docs/images/jugnu.jpg)

*One click on the loop condition highlights it in the code and in the control flow graph.*

## Group members

| Name | Roll number |
|---|---|
| Arham Mustafa | CSC-24S-038 |
| Mohammad Sufyan | CSC-24S-016 |
| Amrita Kumari | CSC-24S-051 |

## About the project

Compiler courses usually teach each phase separately, so it is hard to see what happens to one line of code on its way through all of them. Jugnu makes that visible. Click any part of a program, and the same part lights up in every phase. If the optimizer removed it, the page says which pass did so and why.

Here is a complete program:

```
scene factorial(n: number): number {
  agar (n <= 1) { yelo 1; }
  yelo n * factorial(n - 1);
}

rakho x: number = factorial(5);
bolo("Jawab:", x);
```

It prints `Jawab: 120`. Here `scene` declares a function and `yelo` returns a value.

## The compiler

The compiler is hand-written: it uses no parser generator, lexer library or WebAssembly assembler. Programs are never translated to JavaScript.

| Component | What it does | Code |
|---|---|---|
| Lexical analysis | Splits the code into tokens and accepts several spellings of a keyword, such as `rakho` and `rakkho` | [`lexer`](src/compiler/lexer) |
| Syntax analysis | Builds the syntax tree by recursive descent, and goes on after a mistake to find more | [`parser`](src/compiler/parser) |
| Semantic analysis | Checks types, scopes and control flow | [`semantic`](src/compiler/semantic) |
| Symbol table | Keeps every variable and function with its type and scope | [`semantic`](src/compiler/semantic) |
| Intermediate code | Turns the tree into three-address code in basic blocks | [`ir`](src/compiler/ir) |
| Optimization | Runs seven passes, such as constant folding and dead code elimination | [`optimizer`](src/compiler/optimizer) |
| Code generation | Produces bytecode for our own virtual machine, and WebAssembly | [`codegen`](src/compiler/codegen) |

## What you can do on the page

- **Trace** any part of a program through all the phases.
- **Step** through a program and watch its stack, variables and function calls.
- **See the control flow** of each function as a graph.
- **Compare** the code before and after optimizing, with the reason for each change.
- **Run** the same program on the virtual machine or as WebAssembly.
- **Read errors** in Roman Urdu or English. For a misspelled name, the compiler suggests the right one.

The page comes with nine sample programs, a dark and a light theme, and a layout for narrow screens.

## Run it

You need [Node.js](https://nodejs.org) 22.13 or later, except versions 23 and 25.

```bash
git clone https://github.com/arhamscripts/jugnu.git
cd jugnu
npm install
npm run dev
```

Then open the address that the last command prints. To try it out, choose a program at the top, press **Run**, and click anything in the code.

## Testing

Over 1,000 automatic tests check the project. Whole programs run on both the virtual machine and WebAssembly, with and without optimization, and all four results must agree.

```bash
npm test            # all tests
npm test -- lexer   # the tests of one phase
npm run typecheck   # TypeScript check
npm run lint        # ESLint
npm run build       # production build
```

## Documents

- [Technical report](docs/report.md): how the compiler works, why it is built this way, and the results
- [Language specification](SPEC.md): the grammar, types, error codes and design of every phase
- [Demo script](docs/demo.md): a 7-minute tour, with questions and answers

Built with TypeScript, React, Vite and the Monaco editor.
