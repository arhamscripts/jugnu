# Jugnu: Language and Compiler Specification

**Jugnu** (firefly) is a small, statically typed language with Roman Urdu keywords. Its compiler runs in the browser and lights up each line of code as it moves through every phase.

- File extension: `.jugnu`
- Pitch: *A compiler that teaches how compilers work, in the language students actually type in.*
- Status: Draft 1. Change this file first, then the code.

---

## 1. Goals

1. Implement all seven required components with working code: lexical analysis, syntax analysis, semantic analysis, intermediate code generation, optimization, code generation and symbol table management.
2. Let the user click any piece of source code and see what it became in every phase (**click-to-trace**).
3. Produce real output: WebAssembly for execution, and bytecode for our own virtual machine (VM) for step-by-step viewing.
4. Report errors in clear Roman Urdu, with an English switch.

**Not in version 1:** classes, modules, user input, nested arrays, closures, garbage collection.

---

## 2. A first look

```jugnu
// Factorial ka program
scene factorial(n: number): number {
  agar (n <= 1) { yelo 1; }
  yelo n * factorial(n - 1);
}

rakho x: number = factorial(5);
bolo("Jawab:", x);

agar (x > 100) {
  bolo("Bara number");
} warna {
  bolo("Chota number");
}
```

Output:

```output
Jawab: 120
Bara number
```

---

## 3. Lexical structure

### 3.1 Keywords and accepted spellings

Keywords are words students already use in chat, including everyday English ones like `number`. Roman Urdu has no single standard spelling, so the lexer maps several spellings to one canonical keyword. Every spelling below is reserved and cannot be used as an identifier. Keywords are lowercase only.

| Canonical | Also accepted | Meaning | Why this word |
|---|---|---|---|
| `rakho` | `rakkho`, `rkho` | declare a variable | "x mein 5 rakho" |
| `scene` | `seen` | declare a function | "kya scene hai?" |
| `yelo` | `yehlo`, `yeylo` | return | "ye lo, result" |
| `agar` | `agr` | if | |
| `warna` | `wrna`, `varna` | else | |
| `jabtak` | `jabtk`, `jbtk` | while | |
| `phirse` | `firse`, `phrse` | for | "phir se karo" |
| `bas` | `bus`, `bss` | break | "bas, enough" |
| `choro` | `chhoro`, `chorro` | continue | "isay choro, next" |
| `bolo` | `bol` | print | "screen pe bolo" |
| `number` | | 32-bit whole number | |
| `decimal` | | 64-bit decimal number | |
| `text` | | text | |
| `yesno` | | boolean | |
| `sahi` | `sai` | true | |
| `galat` | `ghalat`, `glt` | false | |
| `aur` | | and | |
| `ya` | `yaa` | or | |
| `nahi` | `nhi`, `nahin`, `nahee` | not | |

The token keeps both the canonical keyword and the original spelling. The token panel shows both.

`or` is deliberately **not** an alias of `aur`, because in English it means the opposite operation.

### 3.2 Other tokens

- **Identifier:** `[A-Za-z_][A-Za-z0-9_]*`, case-sensitive
- **Integer:** `[0-9]+`, maximum `2147483647`
- **Decimal:** `[0-9]+\.[0-9]+`
- **String:** double quotes, single line, escapes `\n`, `\t`, `\"`, `\\`
- **Operators:** `+ - * / % = == != < <= > >=`
- **Punctuation:** `( ) { } [ ] , ; :`
- **Comments:** `// line` and `/* block */` (not nested)

Always match the longest token, so `<=` is one token. A number followed directly by a letter, such as `12abc`, is error E103.

---

## 4. Grammar (EBNF)

Keywords are shown in canonical spelling.

```ebnf
program      = { funcDecl | statement } EOF ;

funcDecl     = "scene" IDENT "(" [ params ] ")" [ ":" type ] block ;
params       = param { "," param } ;
param        = IDENT ":" type ;
type         = baseType [ "[" "]" ] ;
baseType     = "number" | "decimal" | "text" | "yesno" ;

block        = "{" { statement } "}" ;
statement    = varDecl | ifStmt | whileStmt | forStmt
             | returnStmt | breakStmt | continueStmt
             | printStmt | block
             | assignment ";" | callStmt ;

varDecl      = "rakho" IDENT [ ":" type ] "=" expression ";" ;
ifStmt       = "agar" "(" expression ")" block
               [ "warna" ( ifStmt | block ) ] ;
whileStmt    = "jabtak" "(" expression ")" block ;
forStmt      = "phirse" "(" ( varDecl | assignment ";" )
               expression ";" assignment ")" block ;
returnStmt   = "yelo" [ expression ] ";" ;
breakStmt    = "bas" ";" ;
continueStmt = "choro" ";" ;
printStmt    = "bolo" "(" expression { "," expression } ")" ";" ;
assignment   = target "=" expression ;
target       = IDENT [ "[" expression "]" ] ;
callStmt     = call ";" ;

expression   = andExpr { "ya" andExpr } ;
andExpr      = notExpr { "aur" notExpr } ;
notExpr      = "nahi" notExpr | comparison ;
comparison   = additive [ compareOp additive ] ;
compareOp    = "==" | "!=" | "<" | "<=" | ">" | ">=" ;
additive     = term { ( "+" | "-" ) term } ;
term         = unary { ( "*" | "/" | "%" ) unary } ;
unary        = "-" unary | postfix ;
postfix      = primary { "[" expression "]" } ;
primary      = INTEGER | DECIMAL | STRING | "sahi" | "galat"
             | call | IDENT | cast | arrayLit
             | "(" expression ")" ;
call         = IDENT "(" [ expression { "," expression } ] ")" ;
cast         = ( "number" | "decimal" | "text" ) "(" expression ")" ;
arrayLit     = "[" expression { "," expression } "]" ;
```

**Parsing notes**

- Hand-written recursive descent. No parser generator.
- For a statement that starts with an identifier, parse a `postfix` expression first. If `=` follows, check that it is a valid `target` (else E202). Otherwise it must be a call (else E203).
- Binary arithmetic and logic are left-associative. Comparisons do not chain: `a < b < c` is E204.
- `nahi` binds looser than comparison, so `nahi x == y` means `nahi (x == y)`.
- **Error recovery:** after a syntax error, skip to the next `;`, `}` or statement keyword and continue, so one compile can report several errors. After an error in the header of `agar`, `jabtak`, `phirse` or `scene`, skip to its block and continue there.
- **One mistake, one error:** do not report a syntax error if an error token comes before it in the same statement.
- **Nesting limit:** the syntax tree may be at most 200 levels high. `Program` is level 1, and each pair of parentheses also counts as one level. Check in two places: when recursion goes deeper, and when a loop builds a long chain such as `1 + 1 + 1 + ...`. Report E206 once, at the token that passed the limit, then stop parsing.

---

## 5. Types and semantic rules

### 5.1 Types

| Type | Meaning | WebAssembly form |
|---|---|---|
| `number` | signed 32-bit integer, wraps on overflow | `i32` |
| `decimal` | 64-bit IEEE decimal | `f64` |
| `yesno` | `sahi` or `galat` | `i32` (1 or 0) |
| `text` | immutable text | `i32` handle to a host string table |
| `T[]` | fixed-length array, passed by reference | `i32` address in linear memory |

`number` holds whole numbers only. Do not confuse it with TypeScript's `number`, which also allows decimals.

Array elements must be one of the four base types. A function without a return type produces no value. The symbol panel shows its type as `khali`.

### 5.2 Operators

| Operators | Operands | Result |
|---|---|---|
| `+ - * /` | both `number` | `number` |
| `+ - * /` | both numeric, at least one `decimal` | `decimal` |
| `+` | both `text` | `text` (joined) |
| `%` | both `number` | `number`, sign follows the left operand |
| unary `-` | numeric | same type |
| `< <= > >=` | both numeric | `yesno` |
| `== !=` | same base type, or both numeric | `yesno` |
| `aur ya nahi` | `yesno` | `yesno` |
| `[ ]` (index) | an array, then a `number` | the element type |

- Integer division truncates toward zero. `-2147483648 / -1` wraps to `-2147483648`.
- Integer `/` or `%` by zero is runtime error E501. Decimal division follows IEEE rules.
- Text is compared by content. Arrays cannot be compared.
- `aur` and `ya` short-circuit. Operands and arguments are evaluated left to right.

### 5.3 Conversions

- **Automatic:** only `number` to `decimal`, in mixed arithmetic or comparison, assignment, arguments and return values. Array types never convert.
- **Explicit:** `number(x)` takes either numeric type and drops the decimal part (E504 if the result does not fit or is NaN). `decimal(x)` takes either numeric type. `text(x)` takes any base type.
- Every other conversion is E314.
- Using an array where only a base type fits, such as in `bolo` or inside another array, is E303.

### 5.4 Names and scopes

- Each block, function and `phirse` header opens a scope. Parameters share a scope with the function body.
- Declaring a name twice in one scope is E302. An inner scope may shadow an outer one.
- A variable is visible only after its declaration ends. Functions are visible everywhere, so they can be called before they are written.
- Functions, variables and built-ins share one namespace. Built-in names cannot be redeclared.
- A function can only be called. Using its name like a variable is E315.
- Functions are declared only at the top level (E205).
- **Functions cannot use top-level variables (E311).** They must receive them as parameters. This prevents a function from reading a variable before it has a value.

### 5.5 Other checks

- Conditions must be `yesno` (E305).
- A function with a return type must return on every path (E308). A block returns if it contains a `yelo`, or an `agar`/`warna` in which both branches return. Loops never count.
- `yelo` is allowed only inside functions. `bas` and `choro` are allowed only inside loops. In a `phirse` loop, `choro` runs the update step next.
- All elements of an array literal must have exactly the same type (E313), so write `[1.0, 2.5]`, not `[1, 2.5]`.
- Unused variables and unreachable code are warnings and do not stop compilation.

### 5.6 Built-in functions

| Function | Result |
|---|---|
| `kitne(list)` | length of any array, as `number` |
| `bharo(size, value)` | new array of `size` copies of `value`; E503 if `size` is negative |

### 5.7 Printing

`bolo` prints its values separated by one space, then a new line. It accepts base types only.

- `yesno` prints as `sahi` or `galat`.
- `decimal` uses JavaScript's number text, plus `.0` when that text contains only digits and an optional minus sign. So `4.0` prints `4.0`.
- `text(x)` uses the same formatting. Both backends must call one shared `formatValue` function.

---

## 6. Diagnostics

Each message exists in Roman Urdu and English in one catalog file. Compiler code reports a code and arguments, never finished text.

| Code | Phase | Meaning |
|---|---|---|
| E101 | Lexer | unknown character |
| E102 | Lexer | string not closed |
| E103 | Lexer | malformed number |
| E104 | Lexer | integer too large |
| E105 | Lexer | comment not closed |
| E106 | Lexer | invalid escape |
| E201 | Parser | expected one thing, found another |
| E202 | Parser | invalid assignment target |
| E203 | Parser | expression cannot be a statement |
| E204 | Parser | chained comparison |
| E205 | Parser | function declared inside a block |
| E206 | Parser | code nested too deeply (limit 200 levels) |
| E301 | Semantic | name not declared |
| E302 | Semantic | name already declared |
| E303 | Semantic | type mismatch in assignment, argument or return |
| E304 | Semantic | operator does not support these types |
| E305 | Semantic | condition is not `yesno` |
| E306 | Semantic | wrong number of arguments |
| E307 | Semantic | calling something that is not a function |
| E308 | Semantic | missing `yelo` on some path |
| E309 | Semantic | `yelo` outside a function |
| E310 | Semantic | `bas` or `choro` outside a loop |
| E311 | Semantic | top-level variable used inside a function |
| E312 | Semantic | using the result of a function that returns nothing |
| E313 | Semantic | array elements have different types |
| E314 | Semantic | conversion not supported |
| E315 | Semantic | function used like a variable |
| W401 | Semantic | variable never used |
| W402 | Semantic | code can never run |
| E501 | Runtime | division by zero |
| E502 | Runtime | array index out of range |
| E503 | Runtime | invalid array size |
| E504 | Runtime | value does not fit in `number` |
| E505 | Runtime | calls nested too deeply (limit 1,000, or the browser's own stack: section 7.7) |
| E506 | Runtime | array memory used up |
| E507 | Runtime | time or step limit reached |
| E508 | Runtime | more than 10,000 lines or 1,000,000 characters printed |
| E509 | Runtime | text too big |

**Where an error points:** E201 at the unexpected token, E302 at the second declaration's name, E308 at the function's name, and everything else at the token or node that caused it.

**Example, E301**

- Roman Urdu: ``Line 5: `cuont` naam ka koi variable nahi mila. Kya aap `count` likhna chahte thay?``
- English: ``Line 5: `cuont` is not declared. Did you mean `count`?``

**Suggestions:** use Damerau-Levenshtein distance against visible names and keywords. Allow distance 1 for names of 3 to 4 letters and 2 for longer names. Do not suggest for shorter names. If the name is a common English keyword (`if`, `while`, `print`), suggest the Jugnu keyword instead.

---

## 7. Compiler pipeline

```
source → Lexer → Parser → Semantic → IR → Optimizer → Codegen → run
                             ↕                          ├─ VM bytecode
                        Symbol Table                    └─ WebAssembly
```

- The parser still runs after lexical errors, skipping the bad tokens.
- Semantic analysis runs only if there are no lexical or syntax errors.
- Later phases run only if there are no errors at all.
- Each phase is a pure function. Compiler code never touches the UI or the DOM.
- If any phase throws, that is a bug in Jugnu and not the user's mistake. The UI always says so. Run must never do nothing silently.
- Walk basic blocks with a worklist, not recursion, because a long program can have thousands of blocks.

### 7.1 Shared data contracts

These types live in `src/compiler/shared/types.ts`. All five members must agree before changing them.

```ts
type NodeId = number;
type SymbolId = number;

interface Span { start: number; end: number; line: number; column: number }   // rules below

type BaseType = 'number' | 'decimal' | 'text' | 'yesno';
type Type =
  | { kind: 'base'; name: BaseType }
  | { kind: 'array'; element: BaseType }
  | { kind: 'void' };

interface Token {
  id: number;           // index in the full token list
  kind: 'keyword' | 'identifier' | 'integer' | 'decimal'
      | 'string' | 'operator' | 'punctuation' | 'error' | 'eof';
  lexeme: string;       // exactly what the user typed
  canonical?: string;   // keywords only
  value?: number | string;
  span: Span;
}

interface AstBase { id: NodeId; span: Span; firstToken: number; lastToken: number }

interface Diagnostic {
  code: string;
  severity: 'error' | 'warning';
  phase: 'lexer' | 'parser' | 'semantic' | 'runtime';
  span: Span;
  args: Record<string, string>;
  suggestion?: string;
}

interface SymbolInfo {
  id: SymbolId;
  name: string;
  kind: 'variable' | 'parameter' | 'function' | 'builtin';
  type: Type;           // return type for functions
  paramTypes?: Type[];
  scopeId: number;
  declaredAt: Span | null;
  references: Span[];
}

interface Scope {
  id: number;
  parentId: number | null;
  kind: 'global' | 'function' | 'block' | 'loop';
  symbolIds: SymbolId[];
}

interface SemanticResult {
  symbols: SymbolInfo[];
  scopes: Scope[];
  types: Map<NodeId, Type>;          // type of each expression
  bindings: Map<NodeId, SymbolId>;   // which symbol each name means
  widenings: Set<NodeId>;            // Jugnu number expressions converted to decimal
  diagnostics: Diagnostic[];
}
```

**Position rules**

- `start` and `end` are 0-based offsets into the JavaScript source string. `end` is exclusive.
- `line` and `column` describe `start` and begin at 1. A tab counts as one column. This matches Monaco.
- A line ends at `\n`. `\r` is whitespace.
- Whitespace and comments are not tokens. Error tokens stay in the list, and the parser skips them without renumbering.
- The `eof` token is last and has zero length.
- `firstToken` and `lastToken` are token ids, both inclusive.

### 7.2 AST nodes

```ts
interface Program extends AstBase { kind: 'Program'; items: (FuncDecl | Stmt)[] }
interface FuncDecl extends AstBase {
  kind: 'FuncDecl'; name: string; nameSpan: Span;
  params: Param[]; returnType: TypeNode | null; body: Block;
}
interface Param extends AstBase { kind: 'Param'; name: string; nameSpan: Span; type: TypeNode }
interface TypeNode extends AstBase { kind: 'TypeNode'; base: BaseType; isArray: boolean }

type Stmt = VarDecl | Assign | If | While | For | Return | Break
          | Continue | Print | Block | CallStmt;

interface VarDecl extends AstBase {
  kind: 'VarDecl'; name: string; nameSpan: Span;
  declaredType: TypeNode | null; init: Expr;
}
interface Assign extends AstBase { kind: 'Assign'; target: Name | Index; value: Expr }
interface If extends AstBase { kind: 'If'; cond: Expr; then: Block; else: Block | If | null }
interface While extends AstBase { kind: 'While'; cond: Expr; body: Block }
interface For extends AstBase {
  kind: 'For'; init: VarDecl | Assign; cond: Expr; update: Assign; body: Block;
}
interface Return extends AstBase { kind: 'Return'; value: Expr | null }
interface Break extends AstBase { kind: 'Break' }
interface Continue extends AstBase { kind: 'Continue' }
interface Print extends AstBase { kind: 'Print'; args: Expr[] }
interface Block extends AstBase { kind: 'Block'; body: Stmt[] }
interface CallStmt extends AstBase { kind: 'CallStmt'; call: Call }

type Expr = IntLit | DecimalLit | StringLit | BoolLit | Name | Call
          | Cast | ArrayLit | Index | Unary | Binary | Logical;

interface IntLit extends AstBase { kind: 'IntLit'; value: number }
interface DecimalLit extends AstBase { kind: 'DecimalLit'; value: number }
interface StringLit extends AstBase { kind: 'StringLit'; value: string }
interface BoolLit extends AstBase { kind: 'BoolLit'; value: boolean }
interface Name extends AstBase { kind: 'Name'; name: string }
interface Call extends AstBase { kind: 'Call'; callee: string; calleeSpan: Span; args: Expr[] }
interface Cast extends AstBase { kind: 'Cast'; to: 'number' | 'decimal' | 'text'; value: Expr }
interface ArrayLit extends AstBase { kind: 'ArrayLit'; elements: Expr[] }
interface Index extends AstBase { kind: 'Index'; array: Expr; index: Expr }
interface Unary extends AstBase { kind: 'Unary'; operator: '-' | 'nahi'; operand: Expr }
interface Binary extends AstBase {
  kind: 'Binary';
  operator: '+' | '-' | '*' | '/' | '%' | '==' | '!=' | '<' | '<=' | '>' | '>=';
  left: Expr; right: Expr;
}
interface Logical extends AstBase { kind: 'Logical'; operator: 'aur' | 'ya'; left: Expr; right: Expr }

type AstNode = Program | FuncDecl | Param | TypeNode | Stmt | Expr;
interface ParseResult { program: Program; diagnostics: Diagnostic[] }
```

- `aur` and `ya` have their own node because they short-circuit.
- Parentheses create no node, but the enclosing node's span must include them. In `(a + b) * c`, the `*` node starts at `(`, while the `+` node covers only `a + b`.
- In an assignment to an `Index`, its `array` must be a `Name` (else E202).
- A statement with a syntax error is left out of the tree. There is no error node.
- `bindings` has an entry for every `Name`, `Call`, `VarDecl`, `Param` and `FuncDecl` node.
- Built-in functions accept more than one type, so their symbols have no `paramTypes`. The real result type of each call is in `types`. The `type` of `bharo` is only a placeholder.

### 7.3 Intermediate representation (IR)

The IR is three-address code grouped into basic blocks. Top-level statements become a function shown as `<main>`, which cannot clash with a user's name.

```ts
type Operand =
  | { kind: 'const'; type: BaseType; value: number | string | boolean }
  | { kind: 'temp'; id: number; type: Type }
  | { kind: 'var'; symbolId: SymbolId; name: string; type: Type };

type Dest = Exclude<Operand, { kind: 'const' }>;

interface InstrBase { id: number; origins: NodeId[] }   // origins power click-to-trace

type Instr = InstrBase & (
  | { op: 'binary'; operator: string; dest: Dest; left: Operand; right: Operand }
  | { op: 'unary'; operator: 'neg' | 'not'; dest: Dest; value: Operand }
  | { op: 'copy'; dest: Dest; value: Operand }
  | { op: 'cast'; to: BaseType; dest: Dest; value: Operand }
  | { op: 'call'; dest?: Dest; fn: SymbolId; args: Operand[] }
  | { op: 'print'; args: Operand[] }
  | { op: 'newArray'; dest: Dest; elements: Operand[] }
  | { op: 'fillArray'; dest: Dest; size: Operand; value: Operand }
  | { op: 'load'; dest: Dest; array: Operand; index: Operand }
  | { op: 'store'; array: Operand; index: Operand; value: Operand }
  | { op: 'length'; dest: Dest; array: Operand }
);

type Terminator = InstrBase & (
  | { op: 'jump'; target: number }
  | { op: 'branch'; cond: Operand; ifTrue: number; ifFalse: number }
  | { op: 'return'; value?: Operand }
);

interface BasicBlock { id: number; instrs: Instr[]; terminator: Terminator }
interface IRFunction {
  symbolId: SymbolId | null;   // null only for top-level code
  name: string;                // for display only
  params: SymbolId[];
  blocks: BasicBlock[];        // blocks[0] is the entry
}
interface IRProgram { functions: IRFunction[] }
```

- The IR is not in SSA form.
- Look up functions by `symbolId`, never by `name`.
- `aur` and `ya` become branches. Their result is a temp that is written in two blocks. All other temps are written once.
- Calls to `kitne` and `bharo` become `length` and `fillArray`, not `call`.
- `origins[0]` is the node blamed if the instruction raises a runtime error. Passes that merge instructions must keep it first.
- Both backends receive the `IRProgram` and the symbol list, which holds parameter and return types.
- Automatic conversions become explicit `cast` instructions.

### 7.4 Optimizer

Run the passes in this order. Repeat until nothing changes, up to 10 rounds.

1. **Constant folding:** `2 * 10` becomes `20`
2. **Algebraic simplification:** `x + 0`, `x * 1`, `x * 0` for `number`; only `x * 1` and `x / 1` for `decimal`
3. **Constant and copy propagation** within a block
4. **Common subexpression elimination** within a block
5. **Copy merging:** `t = a + b; v = t` becomes `v = a + b` when `t` is not used elsewhere
6. **Dead code elimination** using liveness analysis
7. **Control flow cleanup:** constant branches, unreachable blocks, jumps to jumps

**Safety rules**

- Optimized and unoptimized programs must behave identically, including runtime errors.
- Folding must use the same wrapping and division rules as the running program.
- Never fold integer division by zero.
- Do not fold a text join if the result is longer than 1,000 characters.
- Never delete prints, calls, stores, or anything that could raise a runtime error.
- **Exception for limits:** removing or folding work may make a program use less of a limit, never more. So an optimized program may avoid E506 or E509, but may never gain one. An instruction that can raise nothing except E506 or E509 may be removed.

Each change is logged for the UI:

```ts
interface OptimizationStep {
  round: number; pass: string; functionName: string;
  before: string; after: string | null;   // null means removed
  instrIds: number[]; origins: NodeId[];
}
```

The report compares instruction counts before and after. Terminators count as instructions.

### 7.5 Backend A: Jugnu VM

A stack machine with one frame per call. Each bytecode instruction keeps the `id` of its IR instruction.

| Group | Instructions |
|---|---|
| Values | `PUSH const`, `LOAD slot`, `STORE slot`, `POP` |
| Integer maths | `ADD_I`, `SUB_I`, `MUL_I`, `DIV_I`, `MOD_I`, `NEG_I` |
| Decimal maths | `ADD_F`, `SUB_F`, `MUL_F`, `DIV_F`, `NEG_F` |
| Text | `CONCAT` |
| Comparison and logic | `EQ`, `NE`, `LT`, `LE`, `GT`, `GE`, `NOT` |
| Conversion | `TO_I`, `TO_F`, `TO_S` |
| Arrays | `NEW_ARRAY n`, `FILL_ARRAY`, `GET_INDEX`, `SET_INDEX`, `LENGTH` |
| Control | `JUMP addr`, `JUMP_IF_FALSE addr`, `CALL fn argc`, `RETURN`, `RETURN_VALUE` |
| Output | `PRINT n` |

The VM exposes `step()`, which runs one instruction and returns the current instruction, stack, variables and call frames.

### 7.6 Backend B: WebAssembly

- Emit the binary with our own small encoder. Also emit readable text (WAT) for the UI.
- **Control flow:** WebAssembly has no free jumps. Give each function a `$block` local and one `loop` that selects the current basic block with `br_table`. A jump sets `$block` and repeats the loop.
- **Text:** stored in a host string table. Imports handle joining, comparing and converting. They use the same text limits code as the VM.
- **Arrays:** an 8-byte header holding the length, then one 8-byte slot per element. Memory is handed out in order and never freed during a run.
- **Runtime errors:** call an imported `trap(code, nodeId, a, b)`, which throws. `a` and `b` are `f64` details for the message: the index and length for E502, the size for E503, the value for E504. Otherwise they are 0.
- **Locals:** temps whose lifetimes do not overlap share a local. Every local uses part of the browser's own call stack, which must hold 1,000 nested calls.
- **Checkpoints:** after every 1,000,000 block switches and calls, call an imported `checkpoint(nodeId)`. It sends the output so far and says where the program is, which is where E507 points.
- **Integer division:** check for zero and for `-2147483648 / -1` first, because WebAssembly traps on both.
- **Programs that run only on the VM:** browsers refuse a WebAssembly function that is too big. The limits for one function are 65,521 basic blocks, 50,000 locals including parameters, 1,000 parameters, and 7,654,321 bytes of code. Count after optimization. Check them while compiling. If a function passes one, generate no WebAssembly and no WAT. This is not an error in the program, so it has no error code: the program still runs on the VM. The Code panel says so, and so does the Output panel if the user picks WebAssembly and presses Run.

### 7.7 Limits shared by both backends

- Call depth: 1,000, not counting `<main>`. The 1,001st nested call is E505. The WebAssembly backend counts it in a global.
- Early E505: on WebAssembly, every call also uses the browser's own call stack. If a function has many variables in use, that stack can run out before 1,000 nested calls. That is also E505, at the last call, but with its own sentence. It names the real depth, which is in the argument `depth` instead of `limit`, and advises running the program on the VM. How many variables fit depends on the browser and the size of its stack, so the same program can work in one browser and not in another. In Chromium we measured that a function still reaches 1,000 calls with about 25 `decimal` or 50 `number` variables that are all used after the call. With twice as many it reaches about half the depth. The VM keeps its own frames, so it always reaches 1,000.
- Array memory: 1,000,000 slots per run. Each array uses its length plus one.
- Text: one text has at most 1,000,000 UTF-16 units. All texts made by joining or `text(x)` in one run have at most 50,000,000 units, where each costs its length plus 16. Literals cost nothing. Check both before creating the text. Passing either one is E509.
- Printing: 10,000 lines and 1,000,000 UTF-16 units per run, counting the spaces and line ends that `bolo` adds. A `bolo` that would pass either limit prints nothing and is E508.
- Time: programs run in a Web Worker, which is stopped after 10 seconds. The VM also stops after 50,000,000 steps.

---

## 8. Worked example

```jugnu
rakho x = 5;
rakho total: number = 2 * 10 + x;
bolo(total);
```

**Tokens, line 1:** `rakho` keyword, `x` identifier, `=` operator, `5` integer, `;` punctuation

**Symbols**

| Name | Kind | Type | Scope |
|---|---|---|---|
| `x` | variable | `number` | global |
| `total` | variable | `number` | global |

**IR before optimization (6 instructions)**

```
x = 5
t1 = 2 * 10
t2 = t1 + x
total = t2
print total
return
```

**IR after optimization (2 instructions)**

```
print 25
return
```

**VM bytecode**

```
PUSH 25
PRINT 1
RETURN
```

**Output**

```output
25
```

Clicking line 1 highlights its tokens, tree node and first IR instruction. In the optimized view it shows: "`x` ki value aage use ho gayi, is liye ye line hata di gayi."

---

## 9. User interface

### 9.1 Layout

- **Top bar:** Jugnu logo, sample programs, Compile, Run, a choice of VM (the default) or WebAssembly for Run, Step, language switch (Roman Urdu, the default, or English), theme switch
- **Phase rail:** Tokens → Tree → Meaning → IR → Optimize → Code. Each shows waiting, done or error, plus time taken.
- **Left:** Monaco editor with Jugnu highlighting, error underlines and keyword completion
  - Use the `monaco-editor` package without a wrapper. Bundle it with the app, never from another server, and load it separately so the page does not wait for it.
  - Show a plain text box while Monaco loads, and always on touch devices.
  - Tab and Shift+Tab must be able to leave the editor.
- **Right:** panel for the selected phase
- **Bottom:** Output, Problems and Symbol Table tabs

On narrow screens, the editor and panel become tabs.

### 9.2 Panels

| Phase | Panel shows |
|---|---|
| Tokens | table of spelling, canonical form, kind, line and column |
| Tree | collapsible, zoomable syntax tree |
| Meaning | type of each expression, scope tree, checks passed |
| IR | three-address code and control flow graph |
| Optimize | before and after view, list of changes, instruction counts |
| Code | VM bytecode and WAT side by side |
| Step view | current instruction, stack, variables, call frames; only the first 200 characters of a text, and the first 100 elements of an array with how many are hidden |

Every panel has a short "Ye phase kya karta hai?" explanation.

The step view runs unoptimized bytecode by default, so every line of the program has its steps. A switch changes to optimized bytecode.

Lists with more than 500 rows draw 500 at a time, so a very big program cannot freeze the page. For the same reason, the control flow graph shows one function at a time, and a function with more than 500 IR lines only has a list.

### 9.3 Click-to-trace

Selecting something in any panel highlights the matching items in all the others. The chain is:

`source span ↔ tokens ↔ AST node ↔ IR origins ↔ bytecode and WAT`

If the item was optimized away, show which pass removed it and why.

One function, `link(result, selection)` in `src/compiler/trace`, finds everything that belongs to a selection. It is part of the compiler, so it must not import from `src/ui`. Its types are in `src/compiler/trace/types.ts`.

If a traced row is not drawn yet, its panel jumps to it.

### 9.4 Look and feel

- Dark by default, with one warm firefly glow reserved for the traced item. Also provide a light theme.
- Errors use an icon and text as well as colour. All controls work by keyboard. Respect the reduced-motion setting.

---

## 10. More sample programs

### Sorting an array

```jugnu
scene sortKaro(list: number[]) {
  phirse (rakho i = 0; i < kitne(list); i = i + 1) {
    phirse (rakho j = 0; j < kitne(list) - i - 1; j = j + 1) {
      agar (list[j] > list[j + 1]) {
        rakho temp = list[j];
        list[j] = list[j + 1];
        list[j + 1] = temp;
      }
    }
  }
}

rakho numbers = [42, 7, 19, 3];
sortKaro(numbers);
phirse (rakho i = 0; i < kitne(numbers); i = i + 1) {
  bolo(numbers[i]);
}
```

```output
3
7
19
42
```

### Average, skipping absent students

This one also uses the spellings `chhoro` and `nhi`.

```jugnu
rakho marks = [80, 0, 89];
rakho total = 0;
rakho present = 0;

phirse (rakho i = 0; i < kitne(marks); i = i + 1) {
  agar (marks[i] == 0) { chhoro; }
  total = total + marks[i];
  present = present + 1;
}

rakho average = decimal(total) / decimal(present);
bolo("Average:", average);

agar (nhi average < 50.0) {
  bolo("Pass");
} warna {
  bolo("Fail");
}
```

```output
Average: 84.5
Pass
```

---

## 11. Testing

- **Unit tests** for each phase.
- **Program tests:** at least 30 files in `tests/programs/`. Each `name.jugnu` has a `name.out` (expected output), a `name.err` (expected errors), or both when a program prints something and then hits a runtime error. At least 10 should fail on purpose.
- **`.err` format:** one `CODE LINE` pair per line, such as `E301 5`, sorted by position in the source. The list must match exactly, with no missing or extra errors. Warnings are not listed. Test them in unit tests.
- **Line endings:** commit a `.gitattributes` file containing `* text=auto eol=lf`, so tests behave the same on Windows.
- **Four-way check:** run each program that compiles on the VM and on WebAssembly, with and without optimization. All four must give the same output and the same runtime error code and line. Skip this for programs that test the time limit. For programs that test E506 or E509, skip only the comparison between optimized and unoptimized: the VM and WebAssembly must still agree with optimization, and agree without it.
- **Limits:** test each one exactly at the limit, which works, and just over it, which is an error. Test E509 on both backends.
- **Every error code** has at least one test.
- **Every code block in this file** marked `jugnu` is also a test.

---

## 12. Team and milestones

| Member | Compiler part | UI part |
|---|---|---|
| A | Lexer, diagnostics catalog | editor, token panel, app layout |
| B | Parser, error recovery | tree panel |
| C | Semantic analysis, symbol table | meaning and symbol panels |
| D | IR, optimizer | IR, graph and optimize panels |
| E | VM, WebAssembly | code panel, step view, output |

| Milestone | Done when |
|---|---|
| M0 Setup | project builds, tests run, shared types are agreed |
| M1 Thin slice | `bolo(2 + 3);` goes through every phase and prints `5` on the VM, with a basic panel for each phase |
| M2 Full language | every sample in this file works on the VM |
| M3 Optimizer and WebAssembly | the four-way check passes |
| M4 Jugnu experience | click-to-trace, step view and both message languages work |
| M5 Finish | the sample picker and control flow graph work, then tree zoom and the theme switch; 30+ programs pass, UI is polished, report and demo are ready |

If time runs short, protect M1, M2 and click-to-trace. All seven required components already work without WebAssembly, because the VM is a complete backend.
