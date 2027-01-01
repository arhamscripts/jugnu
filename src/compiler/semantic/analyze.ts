import { suggest } from '../diagnostics/suggest';
import type {
  ArrayLit,
  Assign,
  BaseType,
  Binary,
  Block,
  Break,
  Call,
  Cast,
  Continue,
  Diagnostic,
  Expr,
  For,
  FuncDecl,
  Index,
  Logical,
  Name,
  NodeId,
  Program,
  Return,
  SemanticResult,
  Span,
  Stmt,
  SymbolId,
  SymbolInfo,
  Type,
  Unary,
  VarDecl,
} from '../shared/types';
import { alwaysReturns, neverContinues } from './flow';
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
 * Collects the functions first, because they can be called before they are written. Then walks
 * the tree once. Checks on expressions return null for a type that is unknown because of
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
  private readonly topLevelVariables = new Set<string>();
  private loopDepth = 0;
  private returnType: Type | null = null; // of the current function; null outside functions

  analyzeProgram(program: Program): SemanticResult {
    this.declareBuiltins();
    this.declareFunctions(program);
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

  private declareFunctions({ items }: Program): void {
    for (const item of items) {
      if (item.kind === 'VarDecl') this.topLevelVariables.add(item.name);
      if (item.kind !== 'FuncDecl') continue;

      const { id, name, nameSpan, params, returnType } = item;
      // Variables are not declared yet, so a variable above this function needs its own check.
      const symbol = this.topLevelVariables.has(name)
        ? null
        : this.table.declare({
            name,
            kind: 'function',
            type: returnType ? typeFromNode(returnType) : VOID,
            paramTypes: params.map((param) => typeFromNode(param.type)),
            declaredAt: nameSpan,
          });
      if (symbol) this.bindings.set(id, symbol.id);
      else this.report('E302', nameSpan, { name });
    }
  }

  private warnAboutUnusedVariables(): void {
    // A misspelled name would also make the real variable look unused. Fix the errors first.
    if (this.diagnostics.some(({ severity }) => severity === 'error')) return;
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
        for (const arg of statement.args) this.checkBaseValue(arg);
        return;
      case 'Block':
        this.table.openScope('block');
        this.checkStatements(statement.body);
        this.table.closeScope();
        return;
      case 'If':
        this.checkCondition(statement.cond);
        this.checkItem(statement.then);
        if (statement.else) this.checkItem(statement.else);
        return;
      case 'While':
        this.checkCondition(statement.cond);
        return this.checkLoopBody(statement.body);
      case 'For':
        return this.checkFor(statement);
      case 'Break':
      case 'Continue':
        return this.checkLoopExit(statement);
      case 'FuncDecl':
        return this.checkFunction(statement);
      case 'Return':
        return this.checkReturn(statement);
      case 'CallStmt': {
        // Not checkExpression, because a statement may ignore that there is no result.
        const type = this.checkCall(statement.call);
        if (type) this.types.set(statement.call.id, type);
        return;
      }
    }
  }

  private checkFunction({ name, nameSpan, params, returnType, body }: FuncDecl): void {
    // The parameters and the body share one scope, so the body's block does not open another.
    this.table.openScope('function');
    for (const param of params) {
      const symbol = this.table.declare({
        name: param.name,
        kind: 'parameter',
        type: typeFromNode(param.type),
        declaredAt: param.nameSpan,
      });
      if (symbol) this.bindings.set(param.id, symbol.id);
      else this.report('E302', param.nameSpan, { name: param.name });
    }
    this.returnType = returnType ? typeFromNode(returnType) : VOID;
    this.checkStatements(body.body);
    this.returnType = null;
    this.table.closeScope();

    if (returnType && !alwaysReturns(body)) this.report('E308', nameSpan, { name });
  }

  private checkReturn({ value, span }: Return): void {
    const type = value && this.checkExpression(value);
    if (!this.returnType) {
      this.report('E309', span);
    } else if (value) {
      this.checkAssignable(value, type, this.returnType);
    } else if (this.returnType.kind !== 'void') {
      const args = { expected: formatType(this.returnType), found: formatType(VOID) };
      this.report('E303', span, args);
    }
  }

  private checkStatements(statements: Stmt[]): void {
    for (const statement of statements) this.checkItem(statement);
    // One warning for the whole unreachable part, at the place where it starts.
    const last = statements.findIndex(neverContinues);
    if (last !== -1 && last + 1 < statements.length) {
      this.report('W402', statements[last + 1].span);
    }
  }

  private checkCondition(cond: Expr): void {
    const type = this.checkExpression(cond);
    if (type && !isBase(type, 'yesno')) this.report('E305', cond.span, { found: formatType(type) });
  }

  private checkLoopBody(body: Block): void {
    this.loopDepth++;
    this.checkItem(body);
    this.loopDepth--;
  }

  private checkFor({ init, cond, update, body }: For): void {
    // The header has its own scope, so the loop variable ends with the loop.
    this.table.openScope('loop');
    this.checkItem(init);
    this.checkCondition(cond);
    this.checkItem(update);
    this.checkLoopBody(body);
    this.table.closeScope();
  }

  private checkLoopExit({ kind, span }: Break | Continue): void {
    if (this.loopDepth > 0) return;
    this.report('E310', span, { keyword: kind === 'Break' ? 'bas' : 'choro' });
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
    // Changing an element reads the array variable, so `list[0] = 1;` counts as using `list`.
    const targetType =
      target.kind === 'Index' ? this.checkExpression(target) : this.resolveVariable(target);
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
    if (this.isOutsideFunction(name, symbol)) {
      this.report('E311', span, { name });
      return null;
    }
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

  /**
   * Whether a name inside a function means a top-level variable, which functions cannot use.
   * It counts even if the variable is declared further down and is not in the table yet.
   */
  private isOutsideFunction(name: string, symbol: SymbolInfo | undefined): boolean {
    if (!this.returnType) return false;
    return symbol ? this.isTopLevelVariable(symbol) : this.topLevelVariables.has(name);
  }

  private isTopLevelVariable({ kind, scopeId }: SymbolInfo): boolean {
    return kind === 'variable' && scopeId === 0;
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

  /** Checks an expression whose value is needed. */
  private checkExpression(expr: Expr): Type | null {
    const type = this.typeOf(expr);
    if (type?.kind === 'void' && expr.kind === 'Call') {
      this.report('E312', expr.span, { name: expr.callee });
      return null;
    }
    if (type) this.types.set(expr.id, type);
    return type;
  }

  /** Checks a value that must not be an array, such as an argument of `bolo`. */
  private checkBaseValue(expr: Expr): BaseType | null {
    const type = this.checkExpression(expr);
    if (!type) return null;
    if (type.kind === 'base') return type.name;
    this.report('E303', expr.span, { expected: '<basetype>', found: formatType(type) });
    return null;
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
        return this.checkCall(expr);
      case 'ArrayLit':
        return this.checkArrayLiteral(expr);
      case 'Index':
        return this.checkIndex(expr);
    }
  }

  private checkArrayLiteral({ elements }: ArrayLit): Type | null {
    const types = elements.map((element) => this.checkBaseValue(element));
    const first = types.find((type) => type !== null);
    if (!first) return null;
    const different = types.findIndex((type) => type !== null && type !== first);
    if (different !== -1) {
      const args = { expected: first, found: types[different] ?? '' };
      this.report('E313', elements[different].span, args);
    }
    return { kind: 'array', element: first };
  }

  private checkIndex(expr: Index): Type | null {
    const array = this.checkExpression(expr.array);
    const index = this.checkExpression(expr.index);
    if (!array || !index) return null;
    if (array.kind !== 'array' || !isBase(index, 'number')) {
      return this.reportOperator(expr, '[ ]', [array, index]);
    }
    return { kind: 'base', name: array.element };
  }

  /** Returns the result type, which is void for a function that returns nothing. */
  private checkCall(expr: Call): Type | null {
    const { callee, calleeSpan, args } = expr;
    const symbol = this.table.lookup(callee);
    if (symbol?.kind === 'builtin') {
      this.link(expr.id, symbol, calleeSpan);
      return callee === 'kitne' ? this.checkKitne(expr) : this.checkBharo(expr);
    }

    const argTypes = args.map((arg) => this.checkExpression(arg));
    if (!symbol && !this.topLevelVariables.has(callee)) {
      this.reportUndeclared(callee, calleeSpan);
      return null;
    }
    if (symbol) this.link(expr.id, symbol, calleeSpan);
    if (symbol?.kind !== 'function') {
      this.report('E307', calleeSpan, { name: callee });
      return null;
    }

    const paramTypes = symbol.paramTypes ?? [];
    if (this.checkArgumentCount(expr, paramTypes.length)) {
      args.forEach((arg, i) => this.checkAssignable(arg, argTypes[i], paramTypes[i]));
    }
    return symbol.type;
  }

  // kitne(list) gives the length of any array.
  private checkKitne(call: Call): Type {
    const [type] = call.args.map((arg) => this.checkExpression(arg));
    if (this.checkArgumentCount(call, 1) && type && type.kind !== 'array') {
      const args = { expected: '<array>', found: formatType(type) };
      this.report('E303', call.args[0].span, args);
    }
    return NUMBER;
  }

  // bharo(size, value) makes an array, so the type of `value` decides the type of the result.
  private checkBharo(call: Call): Type | null {
    if (!this.checkArgumentCount(call, 2)) {
      for (const arg of call.args) this.checkExpression(arg);
      return null;
    }
    const [size, value] = call.args;
    this.checkAssignable(size, this.checkExpression(size), NUMBER);
    const element = this.checkBaseValue(value);
    return element && { kind: 'array', element };
  }

  private checkArgumentCount({ callee, args, span }: Call, expected: number): boolean {
    if (args.length === expected) return true;
    const counts = { expected: String(expected), found: String(args.length) };
    this.report('E306', span, { name: callee, ...counts });
    return false;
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
    // Suggesting a top-level variable inside a function would only lead to E311.
    const usable = this.table
      .visible()
      .filter((symbol) => !this.returnType || !this.isTopLevelVariable(symbol));
    this.report('E301', span, { name }, suggest(name, usable.map((symbol) => symbol.name)));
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
