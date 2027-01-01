import { notBuiltYet } from '../shared/bug';
import type { Expr, FuncDecl, NodeId, Program, SemanticResult, Stmt, Type } from '../shared/types';

const NUMBER: Type = { kind: 'base', name: 'number' };

/** Finds the type of every expression and builds the symbol table. */
export function analyze(program: Program): SemanticResult {
  const types = new Map<NodeId, Type>();

  function checkStatement(statement: FuncDecl | Stmt): void {
    switch (statement.kind) {
      case 'Print':
        statement.args.forEach(checkExpression);
        return;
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

  function checkExpression(expr: Expr): void {
    types.set(expr.id, typeOf(expr));
  }

  function typeOf(expr: Expr): Type {
    switch (expr.kind) {
      case 'IntLit':
        return NUMBER;
      case 'Binary':
        // Types flow up the tree, so the operands are checked before the operator.
        checkExpression(expr.left);
        checkExpression(expr.right);
        // Both sides are always `number` in M1. M2 checks them here and reports E304.
        return expr.operator === '+' ? NUMBER : notBuiltYet(`operator ${expr.operator}`);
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

  program.items.forEach(checkStatement);

  return {
    symbols: [], // M1 has no way to declare a name
    scopes: [{ id: 0, parentId: null, kind: 'global', symbolIds: [] }],
    types,
    bindings: new Map(),
    widenings: new Set(),
    diagnostics: [],
  };
}
