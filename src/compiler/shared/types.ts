// Data contracts shared by every compiler phase, copied from SPEC.md section 7.
// Change SPEC.md first, and only after all five members agree.
//
// Position rules
// - `start` and `end` are 0-based offsets into the source string. `end` is exclusive.
// - `line` and `column` describe `start` and begin at 1. A tab counts as one column.
// - A line ends at `\n`. `\r` is whitespace.
// - Error tokens stay in the token list, so a token's id is always its index.
// - The `eof` token is last and has zero length.
// - `firstToken` and `lastToken` are token ids, both inclusive.

// ---- 7.1 Shared data contracts ----

export type NodeId = number;
export type SymbolId = number;

export interface Span { start: number; end: number; line: number; column: number }   // rules above

export type BaseType = 'number' | 'decimal' | 'text' | 'yesno';
export type Type =
  | { kind: 'base'; name: BaseType }
  | { kind: 'array'; element: BaseType }
  | { kind: 'void' };

export interface Token {
  id: number;           // index in the full token list
  kind: 'keyword' | 'identifier' | 'integer' | 'decimal'
      | 'string' | 'operator' | 'punctuation' | 'error' | 'eof';
  lexeme: string;       // exactly what the user typed
  canonical?: string;   // keywords only
  value?: number | string;
  span: Span;
}

export interface AstBase { id: NodeId; span: Span; firstToken: number; lastToken: number }

export interface Diagnostic {
  code: string;
  severity: 'error' | 'warning';
  phase: 'lexer' | 'parser' | 'semantic' | 'runtime';
  span: Span;
  args: Record<string, string>;
  suggestion?: string;
}

export interface SymbolInfo {
  id: SymbolId;
  name: string;
  kind: 'variable' | 'parameter' | 'function' | 'builtin';
  type: Type;           // return type for functions
  paramTypes?: Type[];
  scopeId: number;
  declaredAt: Span | null;
  references: Span[];
}

export interface Scope {
  id: number;
  parentId: number | null;
  kind: 'global' | 'function' | 'block' | 'loop';
  symbolIds: SymbolId[];
}

export interface SemanticResult {
  symbols: SymbolInfo[];
  scopes: Scope[];
  types: Map<NodeId, Type>;          // type of each expression
  bindings: Map<NodeId, SymbolId>;   // which symbol each name means
  widenings: Set<NodeId>;            // Jugnu number expressions converted to decimal
  diagnostics: Diagnostic[];
}

// ---- 7.2 AST nodes ----

export interface Program extends AstBase { kind: 'Program'; items: (FuncDecl | Stmt)[] }
export interface FuncDecl extends AstBase {
  kind: 'FuncDecl'; name: string; nameSpan: Span;
  params: Param[]; returnType: TypeNode | null; body: Block;
}
export interface Param extends AstBase { kind: 'Param'; name: string; nameSpan: Span; type: TypeNode }
export interface TypeNode extends AstBase { kind: 'TypeNode'; base: BaseType; isArray: boolean }

export type Stmt = VarDecl | Assign | If | While | For | Return | Break
          | Continue | Print | Block | CallStmt;

export interface VarDecl extends AstBase {
  kind: 'VarDecl'; name: string; nameSpan: Span;
  declaredType: TypeNode | null; init: Expr;
}
export interface Assign extends AstBase { kind: 'Assign'; target: Name | Index; value: Expr }
export interface If extends AstBase { kind: 'If'; cond: Expr; then: Block; else: Block | If | null }
export interface While extends AstBase { kind: 'While'; cond: Expr; body: Block }
export interface For extends AstBase {
  kind: 'For'; init: VarDecl | Assign; cond: Expr; update: Assign; body: Block;
}
export interface Return extends AstBase { kind: 'Return'; value: Expr | null }
export interface Break extends AstBase { kind: 'Break' }
export interface Continue extends AstBase { kind: 'Continue' }
export interface Print extends AstBase { kind: 'Print'; args: Expr[] }
export interface Block extends AstBase { kind: 'Block'; body: Stmt[] }
export interface CallStmt extends AstBase { kind: 'CallStmt'; call: Call }

export type Expr = IntLit | DecimalLit | StringLit | BoolLit | Name | Call
          | Cast | ArrayLit | Index | Unary | Binary | Logical;

export interface IntLit extends AstBase { kind: 'IntLit'; value: number }
export interface DecimalLit extends AstBase { kind: 'DecimalLit'; value: number }
export interface StringLit extends AstBase { kind: 'StringLit'; value: string }
export interface BoolLit extends AstBase { kind: 'BoolLit'; value: boolean }
export interface Name extends AstBase { kind: 'Name'; name: string }
export interface Call extends AstBase { kind: 'Call'; callee: string; calleeSpan: Span; args: Expr[] }
export interface Cast extends AstBase { kind: 'Cast'; to: 'number' | 'decimal' | 'text'; value: Expr }
export interface ArrayLit extends AstBase { kind: 'ArrayLit'; elements: Expr[] }
export interface Index extends AstBase { kind: 'Index'; array: Expr; index: Expr }
export interface Unary extends AstBase { kind: 'Unary'; operator: '-' | 'nahi'; operand: Expr }
export interface Binary extends AstBase {
  kind: 'Binary';
  operator: '+' | '-' | '*' | '/' | '%' | '==' | '!=' | '<' | '<=' | '>' | '>=';
  left: Expr; right: Expr;
}
export interface Logical extends AstBase { kind: 'Logical'; operator: 'aur' | 'ya'; left: Expr; right: Expr }

export type AstNode = Program | FuncDecl | Param | TypeNode | Stmt | Expr;
export interface ParseResult { program: Program; diagnostics: Diagnostic[] }

// ---- 7.3 Intermediate representation (IR) ----

export type Operand =
  | { kind: 'const'; type: BaseType; value: number | string | boolean }
  | { kind: 'temp'; id: number; type: Type }
  | { kind: 'var'; symbolId: SymbolId; name: string; type: Type };

export type Dest = Exclude<Operand, { kind: 'const' }>;

export interface InstrBase { id: number; origins: NodeId[] }   // origins power click-to-trace

export type Instr = InstrBase & (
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

export type Terminator = InstrBase & (
  | { op: 'jump'; target: number }
  | { op: 'branch'; cond: Operand; ifTrue: number; ifFalse: number }
  | { op: 'return'; value?: Operand }
);

export interface BasicBlock { id: number; instrs: Instr[]; terminator: Terminator }
export interface IRFunction {
  symbolId: SymbolId | null;   // null only for top-level code
  name: string;                // for display only
  params: SymbolId[];
  blocks: BasicBlock[];        // blocks[0] is the entry
}
export interface IRProgram { functions: IRFunction[] }

// ---- 7.4 Optimizer ----

export interface OptimizationStep {
  round: number; pass: string; functionName: string;
  before: string; after: string | null;   // null means removed
  instrIds: number[]; origins: NodeId[];
}
