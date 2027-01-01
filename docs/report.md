# Jugnu: technical report

Jugnu (firefly) is a small, statically typed language with Roman Urdu keywords. Its compiler runs entirely in the browser and shows the result of every phase. Clicking any piece of code shows what it became in all the others.

This report explains how the compiler works, why it is built this way, and how we know that it is correct. [`SPEC.md`](../SPEC.md) has the full definition of the language.

## 1. The idea

Compiler courses teach lexing, parsing and code generation as separate topics, so it is hard to see one line of code travel through all of them. Jugnu makes that journey visible, in a language whose keywords are words its users already type: `rakho` (keep), `agar` (if), `bolo` (say).

```jugnu
scene factorial(n: number): number {
  agar (n <= 1) { yelo 1; }
  yelo n * factorial(n - 1);
}
bolo("Jawab:", factorial(5));
```

There is no parser generator, lexer library or WebAssembly assembler. The source is never turned into JavaScript, and `eval` is not used.

## 2. Overview

```
source → tokens → syntax tree → types and symbols → IR → optimized IR → bytecode    → VM
                                                                      → WebAssembly → browser
```

| Required component | Folder | Lines |
|---|---|---|
| Lexical analysis | `src/compiler/lexer` | 200 |
| Syntax analysis | `src/compiler/parser` | 790 |
| Semantic analysis and symbol table | `src/compiler/semantic` | 700 |
| Intermediate code | `src/compiler/ir` | 700 |
| Optimization | `src/compiler/optimizer` | 670 |
| Code generation | `src/compiler/codegen` | 1,310 |

The runtime, the error messages, tracing and the page are extra. The compiler never touches the page: it is a separate TypeScript project without the browser's types, so using `document` there is a type error.

## 3. The phases

### 3.1 Lexer

The lexer reads the source once from left to right and always takes the longest token, so `<=` is one token. Each keyword has several accepted spellings. A token keeps both the spelling and the canonical keyword, so the later phases only know one form, while the page can show both.

`or` is not accepted for `aur` (and), because in English it means the opposite.

### 3.2 Parser

The parser uses **recursive descent**: one function per grammar rule. Operator precedence follows from which function calls which. `parseAdditive` calls `parseTerm`, so `*` binds tighter than `+`.

- **Recovery:** after a mistake, it skips to the next `;`, `}` or statement keyword and goes on, so one compile reports several errors.
- **Nesting limit:** the tree may be 200 levels high. Without a limit, a long chain of parentheses would overflow the browser's stack and crash the compiler.

### 3.3 Semantic analysis

This phase gives every name to one symbol and every expression a type. Scopes form a tree, and a name is looked up from the inner scope outwards. It also checks control flow: a function must reach `yelo` on every path, and code that can never run gets a warning.

For a wrong name it suggests the nearest one by Damerau-Levenshtein distance: for `cuont` it asks whether you meant `count`.

### 3.4 Intermediate representation

The IR is **three-address code** in **basic blocks**. Each line does one thing, and only the last line of a block can jump. The IR is not in SSA form. That keeps it readable, which matters in a compiler that teaches.

The page can draw each function as a **control flow graph**. The layout follows Sugiyama's layered method: find the jumps that close loops, put the blocks in layers, order each layer to avoid crossings, then choose positions.

### 3.5 Optimizer

Seven passes run in a fixed order and repeat until nothing changes, up to 10 rounds, because one pass often makes work for another.

| Pass | Example |
|---|---|
| Constant folding | `2 * 10` → `20` |
| Algebraic simplification | `x + 0` → `x` |
| Constant and copy propagation | `x = 5; t = x + 1` → `t = 5 + 1` |
| Common subexpressions | a second `a * b` reuses the first |
| Copy merging | `t = a + b; v = t` → `v = a + b` |
| Dead code elimination | removes values that nobody uses, found by liveness analysis |
| Control flow cleanup | constant branches and blocks that cannot be reached |

The rule above all others is that optimizing must not change what a program does, **including its runtime errors**. An unused `a / b` stays, because `b` could be zero. Every change is logged with its reason, so the page can say why a line is gone.

### 3.6 Code generation

Jugnu has two backends that share one IR.

- **Jugnu VM:** a stack machine that can run one instruction at a time. It drives the step view.
- **WebAssembly:** our own encoder writes the binary format. WebAssembly has no free jumps, so each function is one loop with a `br_table` that selects the next basic block. Values whose lifetimes do not overlap share a local.

Programs run in a Web Worker. An endless loop is stopped after 10 seconds and never freezes the page.

## 4. Click-to-trace

Every tree node knows its place in the source. Every IR instruction knows the nodes it came from, and every bytecode and WAT line knows its IR instruction:

`source ↔ tokens ↔ tree node ↔ IR ↔ bytecode and WAT`

Optimizer passes carry these links forward, also when they merge two instructions. One function, `link(result, selection)`, follows the chain. All panels use it, so no panel knows about the others.

## 5. Testing

There are 1,077 automatic tests. The most important kinds are:

- **Programs:** 34 complete programs with their expected output. 18 of them must fail with an exact list of errors and lines.
- **Four-way check:** programs run on the VM and on WebAssembly, each with and without optimization. All four must agree on the output, the error code and the line. This tests the optimizer and both backends against each other.
- **Random programs:** generated programs go through the same check, which finds cases that nobody would write by hand.
- **The specification:** every code block in `SPEC.md` is a test, so the document cannot drift from the compiler.
- **The graph:** every function of the samples and of 60 random programs is drawn, and no line may cross a box.
- **Planted bugs:** we put mistakes into the code on purpose to see whether a test notices. Where none did, we improved the tests.

## 6. Results

**Instructions before and after optimizing**, for the sample programs in the app:

| Program | Before | After | Saved |
|---|---|---|---|
| First program | 9 | 4 | 56% |
| What the optimizer does | 19 | 8 | 58% |
| Average | 35 | 29 | 17% |
| Sorting | 49 | 42 | 14% |
| Factorial | 11 | 10 | 9% |

Programs that calculate with known values gain the most. Sorting gains little, because its values are only known while it runs.

**Running time**, median of 5 runs in Node.js on one laptop, including compiling:

| Program | VM | VM, optimized | WebAssembly | WebAssembly, optimized |
|---|---|---|---|---|
| `fib(25)`, recursive | 329 ms | 241 ms | 2.8 ms | 2.4 ms |
| 1,000,000 loop rounds | 1,963 ms | 1,153 ms | 6.2 ms | 7.8 ms |

- WebAssembly is over 100 times faster than the VM on both programs. The VM is made for stepping and explaining, not for speed.
- Our optimizer saves the VM 27% and 41%. On WebAssembly the differences are about a millisecond, too small to draw a conclusion. The likely reason is that the browser's engine optimizes WebAssembly again itself.

## 7. Limits

- There are no classes, modules, user input, nested arrays, closures or garbage collection. Arrays are freed only when the program ends.
- Common subexpressions and propagation work inside one basic block, not across a whole function.
- On WebAssembly, a function with very many variables can use up the browser's stack before 1,000 nested calls. The error says so and advises the VM.
- The graph draws one function at a time, up to 500 IR lines.
- The page was tested in a Chromium browser, including an emulated phone with touch. Other browsers, real phones and screen readers have not been tested.

## 8. Possible next steps

- SSA form, which would let the optimizer work across blocks
- Loop-invariant code motion, which moves work out of loops
- Garbage collection for arrays
- User input
