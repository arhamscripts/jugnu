import type {
  Assign,
  BasicBlock,
  Block,
  Call,
  Dest,
  Expr,
  For,
  FuncDecl,
  If,
  Index,
  Instr,
  InstrBase,
  IRFunction,
  IRProgram,
  Logical,
  Name,
  NodeId,
  Operand,
  Program,
  SemanticResult,
  Stmt,
  SymbolId,
  Terminator,
  Type,
  VarDecl,
  While,
} from '../shared/types';

/** Flattens the checked tree into three-address code. */
export function buildIR(program: Program, semantic: SemanticResult): IRProgram {
  // Instruction ids are unique in the whole program, so all functions share one counter.
  let lastId = 0;
  const newId = () => ++lastId;
  const functions = program.items.filter((item) => item.kind === 'FuncDecl');
  return {
    functions: [
      new FunctionBuilder(semantic, newId).buildMain(program),
      ...functions.map((fn) => new FunctionBuilder(semantic, newId).buildFunction(fn)),
    ],
  };
}

/** Builds one function. */
class FunctionBuilder {
  private nextTempId = 1;
  private nextLabel = 0;
  private readonly blocks: BasicBlock[] = [];
  /** The block being filled. Null after a jump, when the code that follows can never run. */
  private open: { id: number; instrs: Instr[] } | null = null;
  private readonly loops: { breakTo: number; continueTo: number }[] = [];

  constructor(
    private readonly semantic: SemanticResult,
    private readonly newId: () => number,
  ) {}

  buildMain(program: Program): IRFunction {
    this.startBlock(this.newLabel());
    this.buildStatements(program.items);
    if (this.open) this.endBlock({ ...this.base([program.id]), op: 'return' });
    return { symbolId: null, name: '<main>', params: [], blocks: this.numberedBlocks() };
  }

  buildFunction(fn: FuncDecl): IRFunction {
    this.startBlock(this.newLabel());
    this.buildStatements(fn.body.body);
    // Only a function without a return type can get here. The checker made sure of that.
    if (this.open) this.endBlock({ ...this.base([fn.id]), op: 'return' });
    return {
      symbolId: this.symbolIdOf(fn.id),
      name: fn.name,
      params: fn.params.map((param) => this.symbolIdOf(param.id)),
      blocks: this.numberedBlocks(),
    };
  }

  // ---- Statements ----

  private buildStatements(statements: (FuncDecl | Stmt)[]): void {
    for (const statement of statements) {
      // The checker has already warned about code after `yelo`, `bas` or `choro`.
      if (!this.open) return;
      this.buildStatement(statement);
    }
  }

  private buildStatement(statement: FuncDecl | Stmt): void {
    switch (statement.kind) {
      case 'Print': {
        const args = statement.args.map((arg) => this.buildExpression(arg));
        const origins = [statement.id, ...leafIds(statement.args)];
        return this.emit({ ...this.base(origins), op: 'print', args });
      }
      case 'VarDecl':
        return this.buildCopy(statement, statement.init);
      case 'Assign':
        if (statement.target.kind === 'Index') {
          return this.buildStore(statement.id, statement.target, statement.value);
        }
        return this.buildCopy(statement, statement.value, statement.target);
      case 'Block':
        return this.buildStatements(statement.body);
      case 'If':
        return this.buildIf(statement);
      case 'While':
        return this.buildWhile(statement);
      case 'For':
        return this.buildFor(statement);
      case 'Break':
        return this.jump(this.innermostLoop().breakTo, statement.id);
      case 'Continue':
        return this.jump(this.innermostLoop().continueTo, statement.id);
      case 'Return': {
        const value = statement.value && this.buildExpression(statement.value);
        const origins = [statement.id, ...(statement.value ? leafIds([statement.value]) : [])];
        return this.endBlock({ ...this.base(origins), op: 'return', ...(value && { value }) });
      }
      case 'CallStmt': {
        if (this.isBuiltin(statement.call)) {
          this.buildExpression(statement.call);
          return;
        }
        const { args, origins, fn } = this.buildCallParts(statement.call);
        // No dest: the result is ignored. The call comes first, so it is the one blamed.
        this.emit({ ...this.base([...origins, statement.id]), op: 'call', fn, args });
        return;
      }
      case 'FuncDecl':
        return; // built on its own, by buildFunction
    }
  }

  /** Stores a value in a variable. `name` is the node bound to it, if not the statement. */
  private buildCopy(statement: VarDecl | Assign, value: Expr, name?: Name): void {
    const operand = this.buildExpression(value);
    const origins = [statement.id, ...(name ? [name.id] : []), ...leafIds([value])];
    const dest = this.variable((name ?? statement).id);
    this.emit({ ...this.base(origins), op: 'copy', dest, value: operand });
  }

  private buildStore(statementId: NodeId, target: Index, value: Expr): void {
    const array = this.buildExpression(target.array);
    const index = this.buildExpression(target.index);
    const operand = this.buildExpression(value);
    // The target comes first, because a wrong index is its fault and not the value's.
    const origins = [target.id, statementId, ...leafIds([target.array, target.index, value])];
    this.emit({ ...this.base(origins), op: 'store', array, index, value: operand });
  }

  private buildIf(statement: If): void {
    const then = this.newLabel();
    const after = this.newLabel();
    const otherwise = statement.else ? this.newLabel() : after;
    this.buildBranch(statement, statement.cond, then, otherwise);

    this.startBlock(then);
    this.buildStatement(statement.then);
    let isAfterReachable = this.open !== null || !statement.else;
    if (this.open) this.jump(after, statement.id);

    if (statement.else) {
      this.startBlock(otherwise);
      this.buildStatement(statement.else);
      isAfterReachable ||= this.open !== null;
      if (this.open) this.jump(after, statement.id);
    }
    if (isAfterReachable) this.startBlock(after);
  }

  private buildWhile(statement: While): void {
    const condition = this.newLabel();
    const body = this.newLabel();
    const after = this.newLabel();

    this.jump(condition, statement.id);
    this.startBlock(condition);
    this.buildBranch(statement, statement.cond, body, after);

    this.startBlock(body);
    this.buildLoopBody(statement.body, { breakTo: after, continueTo: condition });
    if (this.open) this.jump(condition, statement.id);
    this.startBlock(after);
  }

  private buildFor(statement: For): void {
    const condition = this.newLabel();
    const body = this.newLabel();
    const update = this.newLabel();
    const after = this.newLabel();

    this.buildStatement(statement.init);
    this.jump(condition, statement.id);
    this.startBlock(condition);
    this.buildBranch(statement, statement.cond, body, after);

    this.startBlock(body);
    // `choro` must still run the update. Going to the condition would repeat the same step.
    this.buildLoopBody(statement.body, { breakTo: after, continueTo: update });
    if (this.open) this.jump(update, statement.id);

    this.startBlock(update);
    this.buildStatement(statement.update);
    this.jump(condition, statement.id);
    this.startBlock(after);
  }

  private buildLoopBody(body: Block, targets: { breakTo: number; continueTo: number }): void {
    this.loops.push(targets);
    this.buildStatement(body);
    this.loops.pop();
  }

  private innermostLoop() {
    const loop = this.loops.at(-1);
    if (!loop) throw new Error('Compiler bug: bas or choro outside a loop');
    return loop;
  }

  // ---- Expressions ----

  /** Adds the instructions that compute an expression and returns where its value is. */
  private buildExpression(expr: Expr): Operand {
    const value = this.buildUnconverted(expr);
    if (!this.semantic.widenings.has(expr.id)) return value;
    const dest = this.newTemp({ kind: 'base', name: 'decimal' });
    this.emit({ ...this.base([expr.id]), op: 'cast', to: 'decimal', dest, value });
    return dest;
  }

  private buildUnconverted(expr: Expr): Operand {
    switch (expr.kind) {
      case 'IntLit':
        return { kind: 'const', type: 'number', value: expr.value };
      case 'DecimalLit':
        return { kind: 'const', type: 'decimal', value: expr.value };
      case 'StringLit':
        return { kind: 'const', type: 'text', value: expr.value };
      case 'BoolLit':
        return { kind: 'const', type: 'yesno', value: expr.value };
      case 'Unary': {
        const value = this.buildExpression(expr.operand);
        const dest = this.tempFor(expr);
        const operator = expr.operator === '-' ? 'neg' : 'not';
        const base = this.base([expr.id, ...leafIds([expr.operand])]);
        this.emit({ ...base, op: 'unary', operator, dest, value });
        return dest;
      }
      case 'Binary': {
        const left = this.buildExpression(expr.left);
        const right = this.buildExpression(expr.right);
        const dest = this.tempFor(expr);
        const base = this.base([expr.id, ...leafIds([expr.left, expr.right])]);
        this.emit({ ...base, op: 'binary', operator: expr.operator, dest, left, right });
        return dest;
      }
      case 'Cast': {
        const value = this.buildExpression(expr.value);
        const dest = this.tempFor(expr);
        const base = this.base([expr.id, ...leafIds([expr.value])]);
        this.emit({ ...base, op: 'cast', to: expr.to, dest, value });
        return dest;
      }
      case 'Name':
        return this.variable(expr.id);
      case 'Logical':
        return this.buildLogical(expr);
      case 'Call': {
        if (this.isBuiltin(expr)) return this.buildBuiltinCall(expr);
        const { args, origins, fn } = this.buildCallParts(expr);
        const dest = this.tempFor(expr);
        this.emit({ ...this.base(origins), op: 'call', dest, fn, args });
        return dest;
      }
      case 'ArrayLit': {
        const elements = expr.elements.map((element) => this.buildExpression(element));
        const dest = this.tempFor(expr);
        const base = this.base([expr.id, ...leafIds(expr.elements)]);
        this.emit({ ...base, op: 'newArray', dest, elements });
        return dest;
      }
      case 'Index': {
        const array = this.buildExpression(expr.array);
        const index = this.buildExpression(expr.index);
        const dest = this.tempFor(expr);
        const base = this.base([expr.id, ...leafIds([expr.array, expr.index])]);
        this.emit({ ...base, op: 'load', dest, array, index });
        return dest;
      }
    }
  }

  private isBuiltin(call: Call): boolean {
    return this.semantic.symbols[this.symbolIdOf(call.id)].kind === 'builtin';
  }

  /** Built-ins are single instructions, not calls. */
  private buildBuiltinCall(call: Call): Operand {
    const args = call.args.map((arg) => this.buildExpression(arg));
    const dest = this.tempFor(call);
    const base = this.base([call.id, ...leafIds(call.args)]);
    if (call.callee === 'kitne') this.emit({ ...base, op: 'length', dest, array: args[0] });
    else this.emit({ ...base, op: 'fillArray', dest, size: args[0], value: args[1] });
    return dest;
  }

  private buildCallParts(call: Call) {
    const args = call.args.map((arg) => this.buildExpression(arg));
    return { args, origins: [call.id, ...leafIds(call.args)], fn: this.symbolIdOf(call.id) };
  }

  /**
   * `aur` and `ya` become branches, so the right side runs only when it can change the answer.
   * The result starts as the left value and is replaced if the right side runs.
   */
  private buildLogical(expr: Logical): Operand {
    const right = this.newLabel();
    const after = this.newLabel();
    const left = this.buildExpression(expr.left);
    const dest = this.tempFor(expr);
    const leftOrigins = [expr.id, ...leafIds([expr.left])];
    this.emit({ ...this.base(leftOrigins), op: 'copy', dest, value: left });
    const [ifTrue, ifFalse] = expr.operator === 'aur' ? [right, after] : [after, right];
    this.endBlock({ ...this.base(leftOrigins), op: 'branch', cond: left, ifTrue, ifFalse });

    this.startBlock(right);
    const value = this.buildExpression(expr.right);
    const rightOrigins = [expr.id, ...leafIds([expr.right])];
    this.emit({ ...this.base(rightOrigins), op: 'copy', dest, value });
    this.jump(after, expr.id);
    this.startBlock(after);
    return dest;
  }

  // ---- Blocks ----

  /** A name for a block that may not have been started yet, so jumps can point forwards. */
  private newLabel(): number {
    return this.nextLabel++;
  }

  private startBlock(label: number): void {
    if (this.open) throw new Error('Compiler bug: a block was started before the last one ended');
    this.open = { id: label, instrs: [] };
  }

  private emit(instr: Instr): void {
    if (!this.open) throw new Error('Compiler bug: an instruction was added outside a block');
    this.open.instrs.push(instr);
  }

  private endBlock(terminator: Terminator): void {
    if (!this.open) throw new Error('Compiler bug: a block was ended twice');
    this.blocks.push({ ...this.open, terminator });
    this.open = null;
  }

  private jump(target: number, origin: NodeId): void {
    this.endBlock({ ...this.base([origin]), op: 'jump', target });
  }

  private buildBranch(statement: Stmt, cond: Expr, ifTrue: number, ifFalse: number): void {
    const value = this.buildExpression(cond);
    const base = this.base([statement.id, ...leafIds([cond])]);
    this.endBlock({ ...base, op: 'branch', cond: value, ifTrue, ifFalse });
  }

  /** Renumbers the blocks in the order they appear, so the IR reads B0, B1, B2 from the top. */
  private numberedBlocks(): BasicBlock[] {
    const numbers = new Map(this.blocks.map((block, index) => [block.id, index]));
    const numberOf = (label: number): number => {
      const number = numbers.get(label);
      if (number === undefined) throw new Error('Compiler bug: a jump to a missing block');
      return number;
    };
    return this.blocks.map(({ id, instrs, terminator }) => ({
      id: numberOf(id),
      instrs,
      terminator: withTargets(terminator, numberOf),
    }));
  }

  // ---- Helpers ----

  private base(origins: NodeId[]): InstrBase {
    return { id: this.newId(), origins };
  }

  private symbolIdOf(nodeId: NodeId): SymbolId {
    const symbolId = this.semantic.bindings.get(nodeId);
    if (symbolId === undefined) throw new Error(`Compiler bug: node ${nodeId} has no symbol`);
    return symbolId;
  }

  /** The variable that a name or declaration refers to. */
  private variable(nodeId: NodeId): Dest {
    const symbolId = this.symbolIdOf(nodeId);
    const { name, type } = this.semantic.symbols[symbolId];
    return { kind: 'var', symbolId, name, type };
  }

  private newTemp(type: Type): Dest {
    return { kind: 'temp', id: this.nextTempId++, type };
  }

  private tempFor(expr: Expr): Dest {
    const type = this.semantic.types.get(expr.id);
    if (!type) throw new Error(`Compiler bug: node ${expr.id} has no type`);
    return this.newTemp(type);
  }
}

function withTargets(terminator: Terminator, numberOf: (label: number) => number): Terminator {
  switch (terminator.op) {
    case 'jump':
      return { ...terminator, target: numberOf(terminator.target) };
    case 'branch': {
      const { ifTrue, ifFalse } = terminator;
      return { ...terminator, ifTrue: numberOf(ifTrue), ifFalse: numberOf(ifFalse) };
    }
    case 'return':
      return terminator;
  }
}

/**
 * Literals and names get no instruction of their own. Recording them on the one that uses them
 * means clicking the `2` in `2 + 3` still leads somewhere.
 */
function leafIds(operands: Expr[]): NodeId[] {
  return operands.filter(isLeaf).map((operand) => operand.id);
}

function isLeaf(expr: Expr): boolean {
  return ['IntLit', 'DecimalLit', 'StringLit', 'BoolLit', 'Name'].includes(expr.kind);
}
