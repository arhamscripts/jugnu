# Demo script

About 7 minutes. Run `npm run dev`, open the page on a wide screen, and rehearse once with this list.

## Before you start

- Language: Roman Urdu. Switch to English if the examiner prefers it.
- Theme: Light is easier to read on a projector.
- Without a network the demo still works, because everything runs in the browser.

## The demo

| Time | Do | Say |
|---|---|---|
| 0:00 | Program: **Factorial**. Press **Run**. | "This is Jugnu, a language with Roman Urdu keywords. The compiler runs in this page, without a server." It prints `Jawab: 120`. |
| 0:45 | Program: **Alag alag spelling**, **Compile**, **Tokens** tab. | "People spell Roman Urdu differently. The lexer accepts `rakkho` and `wrna`, and keeps both spellings." |
| 1:30 | Program: **Ghaltiyon wala program**, **Compile**. | "One compile finds three errors, because the compiler goes on after each one. For `cuont` it suggests `count`." |
| 2:15 | Program: **Factorial**, **Compile**. Click `n - 1` in the code, then open each tab. | "One click shows the same piece in every phase: tokens, tree, types, IR and machine code." |
| 3:15 | **IR** tab, **Control flow graph**, program **Average**. | "Each box is a basic block. The dashed line goes back up, so it is a loop." |
| 4:15 | Program: **Optimizer ka kamaal**, **Compile**, **Optimize** tab. Click `rakho bekaar` in the code. | "19 instructions become 8. The bar at the top says which pass removed this line, and why." |
| 5:15 | Program: **Chalte hue error**, **Step**, then **Agli line** about 13 times. | "The step view shows the stack and variables. The program reads past the end of the array and stops with E502 on line 5." |
| 6:15 | Same program, choose **WebAssembly**, **Run**. | "The second backend is real WebAssembly. Same output, same error, same line. Our tests check that for every program." |

If something goes wrong, go back to **Factorial** and press **Run**.

## Questions an examiner may ask

**Why did you write the parser by hand?**
It gives full control over recovery and messages, and each grammar rule is one function that we can explain. A generator would hide exactly what this project is meant to show.

**How does precedence work in recursive descent?**
The rule for `+` calls the rule for `*` to read its operands. So `*` is always grouped first. `nahi` is above comparison, so `nahi x == y` means `nahi (x == y)`.

**What is a basic block?**
Instructions that always run together: you enter at the top and can only jump at the end.

**Why is the IR not in SSA form?**
SSA makes optimizing across blocks easier, but adds phi functions that are hard to read. Our passes mostly work inside a block, and the page has to explain the IR.

**What is liveness analysis?**
It goes backwards through the program and finds which values are still needed later. A value that is not needed is dead, so the instruction can go if it does nothing else.

**When must the optimizer keep an unused instruction?**
When it could raise a runtime error, such as a division or an array read, or when it prints, calls or stores.

**Why two backends?**
The VM can stop after every instruction, which the step view needs. WebAssembly is fast. Comparing them also finds bugs in both.

**WebAssembly has no goto. How do you compile loops?**
Each function is one loop around a `br_table`, which picks the next block by number. To jump, we set that number and repeat the loop.

**How do you know that the optimizer is correct?**
We do not have a proof. We run each test program and many random ones four ways, VM and WebAssembly, with and without optimization, and all must agree.

**How does click-to-trace still work after optimizing?**
Each instruction carries the ids of the tree nodes it came from. When a pass merges two instructions, the new one gets the ids of both.

**What happens with an endless loop?**
Programs run in a Web Worker, which is stopped after 10 seconds. The page never freezes.

**Why is `2147483647 + 1` negative?**
`number` is a 32-bit whole number and wraps around, the same on both backends and in constant folding.

**What would you do next?**
SSA form and moving work out of loops, because the optimizer does not look across blocks yet.
