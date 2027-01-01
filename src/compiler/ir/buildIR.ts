import { notBuiltYet } from '../shared/bug';
import type {
  BasicBlock,
  Dest,
  Expr,
  FuncDecl,
  InstrBase,
  IRFunction,
  IRProgram,
  NodeId,
  Operand,
  Program,
  SemanticResult,
  Stmt,
  Type,
} from '../shared/types';

/** Flattens the checked tree into three-address code. */
export function buildIR(program: Program, semantic: SemanticResult): IRProgram {
  return { functions: [new FunctionBuilder(semantic).buildMain(program)] };
}

/** Builds one function. */
class FunctionBuilder {
  private nextInstrId = 1;
  private nextTempId = 1;
  private readonly instrs: BasicBlock['instrs'] = [];

  constructor(private readonly semantic: SemanticResult) {}

  buildMain(program: Program): IRFunction {
    for (const item of program.items) this.buildStatement(item);
    const entry: BasicBlock = {
      id: 0,
      instrs: this.instrs,
      terminator: { ...this.base([program.id]), op: 'return' },
    };
    return { symbolId: null, name: '<main>', params: [], blocks: [entry] };
  }

  // ---- Statements ----

  private buildStatement(statement: FuncDecl | Stmt): void {
    switch (statement.kind) {
      case 'Print': {
        const args = statement.args.map((arg) => this.buildExpression(arg));
        const origins = [statement.id, ...leafIds(statement.args)];
        this.instrs.push({ ...this.base(origins), op: 'print', args });
        return;
      }
      case 'FuncDecl':
      case 'VarDecl':
      case 'Assign':
      case 'If':
      case 'While':
      case 'For':
      case 'Return':
      case 'Break':
      case 'Continue':
      case 'Block':
      case 'CallStmt':
        return notBuiltYet(statement.kind);
    }
  }

  // ---- Expressions ----

  /** Adds the instructions that compute an expression and returns where its value is. */
  private buildExpression(expr: Expr): Operand {
    const value = this.buildUnconverted(expr);
    if (!this.semantic.widenings.has(expr.id)) return value;
    const dest = this.newTemp({ kind: 'base', name: 'decimal' });
    this.instrs.push({ ...this.base([expr.id]), op: 'cast', to: 'decimal', dest, value });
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
        this.instrs.push({ ...base, op: 'unary', operator, dest, value });
        return dest;
      }
      case 'Binary': {
        const left = this.buildExpression(expr.left);
        const right = this.buildExpression(expr.right);
        const dest = this.tempFor(expr);
        const base = this.base([expr.id, ...leafIds([expr.left, expr.right])]);
        this.instrs.push({ ...base, op: 'binary', operator: expr.operator, dest, left, right });
        return dest;
      }
      case 'Cast': {
        const value = this.buildExpression(expr.value);
        const dest = this.tempFor(expr);
        const base = this.base([expr.id, ...leafIds([expr.value])]);
        this.instrs.push({ ...base, op: 'cast', to: expr.to, dest, value });
        return dest;
      }
      case 'Logical':
      case 'Name':
      case 'Call':
      case 'ArrayLit':
      case 'Index':
        return notBuiltYet(expr.kind);
    }
  }

  // ---- Helpers ----

  private base(origins: NodeId[]): InstrBase {
    return { id: this.nextInstrId++, origins };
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

/**
 * Literals get no instruction of their own. Recording them on the instruction that uses them
 * means clicking the `2` in `2 + 3` still leads somewhere.
 */
function leafIds(operands: Expr[]): NodeId[] {
  return operands.filter(isLeaf).map((operand) => operand.id);
}

function isLeaf(expr: Expr): boolean {
  return ['IntLit', 'DecimalLit', 'StringLit', 'BoolLit'].includes(expr.kind);
}
