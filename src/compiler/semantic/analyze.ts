import { notBuiltYet } from '../shared/bug';
import type {
  Binary,
  Cast,
  Diagnostic,
  Expr,
  FuncDecl,
  Logical,
  NodeId,
  Program,
  SemanticResult,
  Span,
  Stmt,
  Type,
  Unary,
} from '../shared/types';
import { formatType } from './formatType';
import { binaryResult, canCast, DECIMAL, isBase, isNumeric, NUMBER, TEXT, YESNO } from './typeRules';

/** Finds the type of every expression and builds the symbol table. */
export function analyze(program: Program): SemanticResult {
  return new Analyzer().analyzeProgram(program);
}

/**
 * Walks the tree once. Checks on expressions return null for a type that is unknown because of
 * an error already reported, and nothing complains about null. So one mistake gives one error.
 */
class Analyzer {
  private readonly types = new Map<NodeId, Type>();
  private readonly widenings = new Set<NodeId>();
  private readonly diagnostics: Diagnostic[] = [];

  analyzeProgram(program: Program): SemanticResult {
    for (const item of program.items) this.checkItem(item);
    return {
      symbols: [],
      scopes: [{ id: 0, parentId: null, kind: 'global', symbolIds: [] }],
      types: this.types,
      bindings: new Map(),
      widenings: this.widenings,
      diagnostics: this.diagnostics,
    };
  }

  // ---- Statements ----

  private checkItem(statement: FuncDecl | Stmt): void {
    switch (statement.kind) {
      case 'Print':
        for (const arg of statement.args) this.checkExpression(arg);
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

  // ---- Expressions ----

  private checkExpression(expr: Expr): Type | null {
    const type = this.typeOf(expr);
    if (type) this.types.set(expr.id, type);
    return type;
  }

  private typeOf(expr: Expr): Type | null {
    switch (expr.kind) {
      case 'IntLit':
        return NUMBER;
      case 'DecimalLit':
        return DECIMAL;
      case 'StringLit':
        return TEXT;
      case 'BoolLit':
        return YESNO;
      case 'Unary':
        return this.checkUnary(expr);
      case 'Binary':
        return this.checkBinary(expr);
      case 'Logical':
        return this.checkLogical(expr);
      case 'Cast':
        return this.checkCast(expr);
      case 'Name':
      case 'Call':
      case 'ArrayLit':
      case 'Index':
        return notBuiltYet(expr.kind);
    }
  }

  private checkUnary(expr: Unary): Type | null {
    const operand = this.checkExpression(expr.operand);
    if (!operand) return null;
    const isAllowed = expr.operator === '-' ? isNumeric(operand) : isBase(operand, 'yesno');
    return isAllowed ? operand : this.reportOperator(expr, expr.operator, [operand]);
  }

  private checkBinary(expr: Binary): Type | null {
    const left = this.checkExpression(expr.left);
    const right = this.checkExpression(expr.right);
    if (!left || !right) return null;
    const result = binaryResult(expr.operator, left, right);
    if (!result) return this.reportOperator(expr, expr.operator, [left, right]);

    if (isBase(left, 'decimal')) this.widen(expr.right, right);
    if (isBase(right, 'decimal')) this.widen(expr.left, left);
    return result;
  }

  private checkLogical(expr: Logical): Type | null {
    const left = this.checkExpression(expr.left);
    const right = this.checkExpression(expr.right);
    if (!left || !right) return null;
    const isAllowed = isBase(left, 'yesno') && isBase(right, 'yesno');
    return isAllowed ? YESNO : this.reportOperator(expr, expr.operator, [left, right]);
  }

  private checkCast(expr: Cast): Type | null {
    const result: Type = { kind: 'base', name: expr.to };
    const from = this.checkExpression(expr.value);
    if (from && !canCast(from, expr.to)) {
      this.report('E314', expr.span, { from: formatType(from), to: expr.to });
    }
    return result; // known even after an error, because the user wrote it
  }

  /** Marks a `number` that must become a `decimal`. The IR builder adds the conversion. */
  private widen(expr: Expr, type: Type): void {
    if (isBase(type, 'number')) this.widenings.add(expr.id);
  }

  // ---- Errors ----

  private reportOperator(expr: Expr, operator: string, operands: Type[]): null {
    this.report('E304', expr.span, { operator, types: operands.map(formatType).join(', ') });
    return null;
  }

  private report(code: string, span: Span, args: Record<string, string> = {}): void {
    this.diagnostics.push({ code, severity: 'error', phase: 'semantic', span, args });
  }
}
