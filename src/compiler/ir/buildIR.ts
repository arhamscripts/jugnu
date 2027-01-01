import { notBuiltYet } from '../shared/bug';
import type {
  BasicBlock,
  Dest,
  Expr,
  FuncDecl,
  InstrBase,
  IRProgram,
  NodeId,
  Operand,
  Program,
  SemanticResult,
  Stmt,
} from '../shared/types';

/** Flattens the checked tree into three-address code. */
export function buildIR(program: Program, semantic: SemanticResult): IRProgram {
  let nextInstrId = 1;
  let nextTempId = 1;
  const instrs: BasicBlock['instrs'] = [];

  const base = (origins: NodeId[]): InstrBase => ({ id: nextInstrId++, origins });

  function newTemp(expr: Expr): Dest {
    const type = semantic.types.get(expr.id);
    if (!type) throw new Error(`Compiler bug: node ${expr.id} has no type`);
    return { kind: 'temp', id: nextTempId++, type };
  }

  function buildStatement(statement: FuncDecl | Stmt): void {
    switch (statement.kind) {
      case 'Print': {
        const args = statement.args.map(buildExpression);
        instrs.push({ ...base([statement.id, ...literalIds(statement.args)]), op: 'print', args });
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

  /** Adds the instructions that compute an expression and returns where its value is. */
  function buildExpression(expr: Expr): Operand {
    switch (expr.kind) {
      case 'IntLit':
        return { kind: 'const', type: 'number', value: expr.value };
      case 'Binary': {
        const left = buildExpression(expr.left);
        const right = buildExpression(expr.right);
        const dest = newTemp(expr);
        const origins = [expr.id, ...literalIds([expr.left, expr.right])];
        instrs.push({ ...base(origins), op: 'binary', operator: expr.operator, dest, left, right });
        return dest;
      }
      case 'DecimalLit':
      case 'StringLit':
      case 'BoolLit':
      case 'Name':
      case 'Call':
      case 'Cast':
      case 'ArrayLit':
      case 'Index':
      case 'Unary':
      case 'Logical':
        return notBuiltYet(expr.kind);
    }
  }

  program.items.forEach(buildStatement);
  const entry: BasicBlock = {
    id: 0,
    instrs,
    terminator: { ...base([program.id]), op: 'return' },
  };
  return { functions: [{ symbolId: null, name: '<main>', params: [], blocks: [entry] }] };
}

/**
 * A literal gets no instruction of its own. Recording it on the instruction that uses it
 * means clicking the `2` in `2 + 3` still leads somewhere.
 */
function literalIds(operands: Expr[]): NodeId[] {
  return operands.filter((operand) => operand.kind === 'IntLit').map((operand) => operand.id);
}
