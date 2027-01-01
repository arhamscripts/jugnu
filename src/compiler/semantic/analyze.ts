import { suggest } from '../diagnostics/suggest';
import { notBuiltYet } from '../shared/bug';
import type {
  Assign,
  Binary,
  Cast,
  Diagnostic,
  Expr,
  FuncDecl,
  Logical,
  Name,
  NodeId,
  Program,
  SemanticResult,
  Span,
  Stmt,
  SymbolId,
  SymbolInfo,
  Type,
  Unary,
  VarDecl,
} from '../shared/types';
import { formatType } from './formatType';
import { SymbolTable } from './symbolTable';
import {
  binaryResult,
  canCast,
  DECIMAL,
  isBase,
  isNumeric,
  isSameType,
  NUMBER,
  TEXT,
  typeFromNode,
  VOID,
  YESNO,
} from './typeRules';

/** Finds the type of every expression and builds the symbol table. */
export function analyze(program: Program): SemanticResult {
  return new Analyzer().analyzeProgram(program);
}

/**
 * Walks the tree once. Checks on expressions return null for a type that is unknown because of
 * an error already reported, and nothing complains about null. So one mistake gives one error.
 */
class Analyzer {
  private readonly table = new SymbolTable();
  private readonly types = new Map<NodeId, Type>();
  private readonly bindings = new Map<NodeId, SymbolId>();
  private readonly widenings = new Set<NodeId>();
  private readonly diagnostics: Diagnostic[] = [];
  private readonly readSymbols = new Set<SymbolId>();
  private readonly untypedSymbols = new Set<SymbolId>(); // declared with a broken value

  analyzeProgram(program: Program): SemanticResult {
    this.declareBuiltins();
    for (const item of program.items) this.checkItem(item);
    this.warnAboutUnusedVariables();
    return {
      symbols: this.table.symbols,
      scopes: this.table.scopes,
      types: this.types,
      bindings: this.bindings,
      widenings: this.widenings,
      diagnostics: this.diagnostics,
    };
  }

  /** Built-ins take more than one type, so they have no paramTypes (SPEC section 7.2). */
  private declareBuiltins(): void {
    this.table.declare({ name: 'kitne', kind: 'builtin', type: NUMBER, declaredAt: null });
    this.table.declare({ name: 'bharo', kind: 'builtin', type: VOID, declaredAt: null });
  }

  private warnAboutUnusedVariables(): void {
    // A misspelled name would also make the real variable look unused. Fix the errors first.
    if (this.diagnostics.length > 0) return;
    for (const { id, kind, name, declaredAt } of this.table.symbols) {
      if (kind === 'variable' && declaredAt && !this.readSymbols.has(id)) {
        this.report('W401', declaredAt, { name });
      }
    }
  }

  // ---- Statements ----

  private checkItem(statement: FuncDecl | Stmt): void {
    switch (statement.kind) {
      case 'VarDecl':
        return this.checkVarDecl(statement);
      case 'Assign':
        return this.checkAssign(statement);
      case 'Print':
        for (const arg of statement.args) this.checkExpression(arg);
        return;
      case 'Block':
        this.table.openScope('block');
        for (const inner of statement.body) this.checkItem(inner);
        this.table.closeScope();
        return;
      case 'FuncDecl':
      case 'If':
      case 'While':
      case 'For':
      case 'Return':
      case 'Break':
      case 'Continue':
      case 'CallStmt':
        return notBuiltYet(statement.kind);
    }
  }

  private checkVarDecl(statement: VarDecl): void {
    const { name, nameSpan, declaredType, init } = statement;
    // The value is checked before the name is declared, so `rakho x = x;` cannot see itself.
    const initType = this.checkExpression(init);
    const written = declaredType && typeFromNode(declaredType);
    if (written) this.checkAssignable(init, initType, written);

    const type = written ?? initType;
    const symbol = this.table.declare({
      name,
      kind: 'variable',
      type: type ?? VOID,
      declaredAt: nameSpan,
    });
    if (!symbol) {
      this.report('E302', nameSpan, { name });
      return;
    }
    if (!type) this.untypedSymbols.add(symbol.id);
    this.bindings.set(statement.id, symbol.id);
  }

  private checkAssign({ target, value }: Assign): void {
    if (target.kind === 'Index') return notBuiltYet('Index');
    const targetType = this.resolveVariable(target);
    if (targetType) this.types.set(target.id, targetType);
    const valueType = this.checkExpression(value);
    if (targetType) this.checkAssignable(value, valueType, targetType);
  }

  /** Checks that a value may be stored where `target` is expected, widening it if needed. */
  private checkAssignable(value: Expr, from: Type | null, target: Type): void {
    if (!from || isSameType(from, target)) return;
    if (isBase(from, 'number') && isBase(target, 'decimal')) {
      this.widen(value, from);
      return;
    }
    const args = { expected: formatType(target), found: formatType(from) };
    this.report('E303', value.span, args);
  }

  // ---- Names ----

  /** Finds the variable a name means and links them. Returns null after reporting an error. */
  private resolveVariable({ id, name, span }: Name): Type | null {
    const symbol = this.table.lookup(name);
    if (!symbol) {
      this.reportUndeclared(name, span);
      return null;
    }
    this.link(id, symbol, span);
    if (symbol.kind === 'function' || symbol.kind === 'builtin') {
      this.report('E315', span, { name });
      return null;
    }
    return this.untypedSymbols.has(symbol.id) ? null : symbol.type;
  }

  private link(nodeId: NodeId, symbol: SymbolInfo, span: Span): void {
    this.bindings.set(nodeId, symbol.id);
    this.table.addReference(symbol.id, span);
  }

  private checkName(expr: Name): Type | null {
    const type = this.resolveVariable(expr);
    const symbolId = this.bindings.get(expr.id);
    if (symbolId !== undefined) this.readSymbols.add(symbolId);
    return type;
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
        return this.checkName(expr);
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

  private reportUndeclared(name: string, span: Span): void {
    const visibleNames = this.table.visible().map((symbol) => symbol.name);
    this.report('E301', span, { name }, suggest(name, visibleNames));
  }

  private report(
    code: string,
    span: Span,
    args: Record<string, string> = {},
    suggestion?: string,
  ): void {
    this.diagnostics.push({
      code,
      severity: code.startsWith('W') ? 'warning' : 'error',
      phase: 'semantic',
      span,
      args,
      ...(suggestion !== undefined && { suggestion }),
    });
  }
}
