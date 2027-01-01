import { suggest } from '../diagnostics/suggest';
import type {
  Assign,
  AstBase,
  BaseType,
  Binary,
  Block,
  Call,
  Diagnostic,
  Expr,
  FuncDecl,
  If,
  Logical,
  Param,
  ParseResult,
  Program,
  Span,
  Stmt,
  Token,
  TypeNode,
  VarDecl,
} from '../shared/types';

const STATEMENT_KEYWORDS = new Set([
  'rakho', 'scene', 'yelo', 'agar', 'jabtak', 'phirse', 'bas', 'choro', 'bolo',
]);
const COMPARE_OPERATORS: readonly Binary['operator'][] = ['==', '!=', '<', '<=', '>', '>='];

const MAX_LEVELS = 200; // SPEC section 4

/** Builds the syntax tree. `allTokens` must be the lexer's full list, ending with `eof`. */
export function parse(allTokens: readonly Token[]): ParseResult {
  return new Parser(allTokens).parseProgram();
}

/**
 * Recursive descent: one method per grammar rule in SPEC section 4.
 * A method that fails reports its error and returns null, and its callers pass the null up to
 * the list of statements, which recovers.
 *
 * The tree has a height limit, because this parser and all later phases use recursion, and a very
 * high tree would overflow the JavaScript stack. A tree grows downwards when `nested` goes into a
 * child, and upwards when `wrapLeft` puts a new node on top of a finished one.
 */
class Parser {
  private readonly tokens: readonly Token[]; // without error tokens
  private readonly errorTokenIds: readonly number[];
  private readonly diagnostics: Diagnostic[] = [];
  private position = 0;
  private nextNodeId = 1;
  private statementStart = 0; // id of the first token, good or bad, of the current statement
  private needsRecovery = false;
  private level = 1; // of the node being parsed; Program is level 1
  private deepest = 1; // the deepest level in the expression being parsed
  private isStopped = false; // after E206, when the rest of the source is not parsed

  constructor(allTokens: readonly Token[]) {
    this.tokens = allTokens.filter((token) => token.kind !== 'error');
    this.errorTokenIds = allTokens
      .filter((token) => token.kind === 'error')
      .map((token) => token.id);
  }

  // ---- Program and statements ----

  // program = { funcDecl | statement } EOF
  parseProgram(): ParseResult {
    const first = this.current();
    const items: Program['items'] = [];
    while (this.current().kind !== 'eof') {
      const item = this.parseItem(true);
      if (item) items.push(item);
    }
    const program: Program = { ...this.node(first, this.current()), kind: 'Program', items };
    return { program, diagnostics: this.diagnostics };
  }

  /** Parses one statement or function, and recovers if it has a syntax error. */
  private parseItem(isTopLevel: true): FuncDecl | Stmt | null;
  private parseItem(isTopLevel: false): Stmt | null;
  private parseItem(isTopLevel: boolean): FuncDecl | Stmt | null {
    const outerStart = this.statementStart;
    this.statementStart = this.position === 0 ? 0 : this.previous().id + 1;

    const startsFunction = this.at('scene');
    if (startsFunction && !isTopLevel) this.report('E205', this.current().span);
    const item = startsFunction
      ? this.nested(() => this.parseFunction())
      : this.parseStatement();
    if (this.needsRecovery) this.recover();

    this.statementStart = outerStart;
    // A misplaced function is still parsed, so that errors inside it are found.
    return startsFunction && !isTopLevel ? null : item;
  }

  private parseStatement(): Stmt | null {
    // A block goes down a level by itself, because it can also be the body of something.
    return this.at('{') ? this.parseBlock() : this.nested(() => this.parseSimpleStatement());
  }

  private parseSimpleStatement(): Stmt | null {
    const token = this.current();
    if (token.kind === 'identifier') return this.parseAssignOrCall();
    switch (token.canonical ?? token.lexeme) {
      case 'rakho':
        return this.ended(this.parseVarDecl());
      case 'agar':
        return this.parseIf();
      case 'jabtak':
        return this.parseWhile();
      case 'phirse':
        return this.parseFor();
      case 'yelo':
        return this.parseReturn();
      case 'bas':
        this.advance();
        return this.ended({ ...this.node(token, token), kind: 'Break' });
      case 'choro':
        this.advance();
        return this.ended({ ...this.node(token, token), kind: 'Continue' });
      case 'bolo':
        return this.parsePrint();
      case '}':
        // Only reached outside every block. Step over it, or the parser would never move on.
        this.fail('<statement>');
        this.advance();
        this.needsRecovery = false;
        return null;
      default:
        return this.fail('<statement>');
    }
  }

  // funcDecl = "scene" IDENT "(" [ params ] ")" [ ":" type ] block
  private parseFunction(): FuncDecl | null {
    const first = this.advance();
    const header = this.parseFunctionHeader();
    if (!header) return this.skipBrokenHeader();
    const body = this.parseBlock();
    if (!body) return null;
    const { name, params, returnType } = header;
    return {
      ...this.node(first, this.previous()),
      kind: 'FuncDecl',
      name: name.lexeme,
      nameSpan: name.span,
      params,
      returnType,
      body,
    };
  }

  private parseFunctionHeader() {
    const name = this.expectName();
    if (!name || !this.expect('(')) return null;
    const params = this.at(')') ? [] : this.parseList(() => this.nested(() => this.parseParam()));
    if (!params || !this.expect(')')) return null;
    const returnType = this.parseTypeAnnotation();
    return returnType === undefined ? null : { name, params, returnType };
  }

  // param = IDENT ":" type
  private parseParam(): Param | null {
    const name = this.expectName();
    if (!name || !this.expect(':')) return null;
    const type = this.parseType();
    if (!type) return null;
    const base = this.node(name, this.previous());
    return { ...base, kind: 'Param', name: name.lexeme, nameSpan: name.span, type };
  }

  /** Parses `[ ":" type ]`. Returns null if it is left out and undefined if it is wrong. */
  private parseTypeAnnotation(): TypeNode | null | undefined {
    if (!this.at(':')) return null;
    this.advance();
    return this.parseType() ?? undefined;
  }

  // type = baseType [ "[" "]" ]
  private parseType(): TypeNode | null {
    return this.nested(() => this.parseTypeTokens());
  }

  private parseTypeTokens(): TypeNode | null {
    const first = this.current();
    const base = baseTypeOf(first);
    if (!base) return this.fail('<type>');
    this.advance();
    const isArray = this.at('[');
    if (isArray) {
      this.advance();
      if (!this.expect(']')) return null;
    }
    return { ...this.node(first, this.previous()), kind: 'TypeNode', base, isArray };
  }

  // block = "{" { statement } "}"
  private parseBlock(): Block | null {
    return this.nested(() => this.parseBlockContents());
  }

  private parseBlockContents(): Block | null {
    const first = this.expect('{');
    if (!first) return null;
    const body: Stmt[] = [];
    while (!this.at('}') && this.current().kind !== 'eof') {
      const statement = this.parseItem(false);
      if (statement) body.push(statement);
    }
    const last = this.expect('}');
    return last && { ...this.node(first, last), kind: 'Block', body };
  }

  // varDecl = "rakho" IDENT [ ":" type ] "=" expression    (the caller reads the ";")
  private parseVarDecl(): VarDecl | null {
    const first = this.advance();
    const name = this.expectName();
    if (!name) return null;
    const declaredType = this.parseTypeAnnotation();
    if (declaredType === undefined || !this.expect('=')) return null;
    const init = this.parseExpression();
    if (!init) return null;
    return {
      ...this.node(first, this.previous()),
      kind: 'VarDecl',
      name: name.lexeme,
      nameSpan: name.span,
      declaredType,
      init,
    };
  }

  // ifStmt = "agar" "(" expression ")" block [ "warna" ( ifStmt | block ) ]
  private parseIf(): If | null {
    const first = this.advance();
    const cond = this.parseCondition();
    const then = cond ? this.parseBlock() : this.skipBrokenHeader();
    if (this.needsRecovery) return null;
    let otherwise: Block | If | null = null;
    if (this.at('warna')) {
      this.advance();
      otherwise = this.at('agar') ? this.nested(() => this.parseIf()) : this.parseBlock();
      if (!otherwise) return null;
    }
    if (!cond || !then) return null;
    return { ...this.node(first, this.previous()), kind: 'If', cond, then, else: otherwise };
  }

  // whileStmt = "jabtak" "(" expression ")" block
  private parseWhile(): Stmt | null {
    const first = this.advance();
    const cond = this.parseCondition();
    if (!cond) return this.skipBrokenHeader();
    const body = this.parseBlock();
    return body && { ...this.node(first, this.previous()), kind: 'While', cond, body };
  }

  // forStmt = "phirse" "(" ( varDecl | assignment ";" ) expression ";" assignment ")" block
  private parseFor(): Stmt | null {
    const first = this.advance();
    const header = this.parseForHeader();
    if (!header) return this.skipBrokenHeader();
    const body = this.parseBlock();
    return body && { ...this.node(first, this.previous()), kind: 'For', ...header, body };
  }

  private parseForHeader() {
    if (!this.expect('(')) return null;
    const init = this.nested<VarDecl | Assign>(() =>
      this.at('rakho') ? this.parseVarDecl() : this.parseAssignment(),
    );
    if (!init || !this.expect(';')) return null;
    const cond = this.parseExpression();
    if (!cond || !this.expect(';')) return null;
    const update = this.nested(() => this.parseAssignment());
    if (!update || !this.expect(')')) return null;
    return { init, cond, update };
  }

  private parseCondition(): Expr | null {
    if (!this.expect('(')) return null;
    const cond = this.parseExpression();
    return cond && this.expect(')') && cond;
  }

  // returnStmt = "yelo" [ expression ] ";"
  private parseReturn(): Stmt | null {
    const first = this.advance();
    const value = this.at(';') ? null : this.parseExpression();
    if (this.needsRecovery) return null;
    return this.ended({ ...this.node(first, this.previous()), kind: 'Return', value });
  }

  // printStmt = "bolo" "(" expression { "," expression } ")" ";"
  private parsePrint(): Stmt | null {
    const first = this.advance();
    if (!this.expect('(')) return null;
    const args = this.parseList(() => this.parseExpression());
    if (!args || !this.expect(')')) return null;
    return this.ended({ ...this.node(first, this.previous()), kind: 'Print', args });
  }

  // assignment ";" | callStmt    (both start with an identifier, so the next token decides)
  private parseAssignOrCall(): Stmt | null {
    const first = this.current();
    const target = this.parsePostfix();
    if (!target) return null;
    if (this.at('=')) return this.ended(this.parseAssignmentTo(first, target));
    if (target.kind !== 'Call') {
      // `rakhoo x = 5;` lands here, so a close keyword is worth suggesting.
      const suggestion = target.kind === 'Name' ? suggest(target.name, []) : undefined;
      this.report('E203', target.span, {}, suggestion);
      this.needsRecovery = true;
      return null;
    }
    // `while (x) {` looks like a call until the brace.
    if (this.at('{')) return this.fail(';', suggest(target.callee, []));
    return this.ended({ ...this.node(first, this.previous()), kind: 'CallStmt', call: target });
  }

  // assignment = target "=" expression    (used in a `phirse` header)
  private parseAssignment(): Assign | null {
    const first = this.current();
    if (first.kind !== 'identifier') return this.fail('<name>');
    const target = this.parsePostfix();
    return target && this.parseAssignmentTo(first, target);
  }

  private parseAssignmentTo(first: Token, target: Expr): Assign | null {
    if (!this.expect('=')) return null;
    const value = this.parseExpression();
    if (!value) return null;
    const isElement = target.kind === 'Index' && target.array.kind === 'Name';
    if (target.kind !== 'Name' && !isElement) {
      this.report('E202', target.span);
      return null;
    }
    return { ...this.node(first, this.previous()), kind: 'Assign', target, value };
  }

  /**
   * Checks the `;` after a statement and stretches the statement over it. Passes null through,
   * so callers can wrap a statement that may have failed.
   */
  private ended<Node extends Stmt>(statement: Node | null): Node | null {
    if (this.needsRecovery) return null;
    const last = this.expect(';');
    if (!last || !statement) return null;
    const span = { ...statement.span, end: last.span.end };
    return { ...statement, span, lastToken: last.id };
  }

  // ---- Expressions, from the loosest operator to the tightest ----

  // expression = andExpr { "ya" andExpr }
  private parseExpression(): Expr | null {
    return this.parseLogical('ya', () => this.parseAnd());
  }

  // andExpr = notExpr { "aur" notExpr }
  private parseAnd(): Expr | null {
    return this.parseLogical('aur', () => this.parseNot());
  }

  private parseLogical(operator: Logical['operator'], next: () => Expr | null): Expr | null {
    return this.withOwnDepth(() => {
      const first = this.current();
      let left = next();
      while (left && this.at(operator)) {
        if (!this.wrapLeft()) return null;
        this.advance();
        const right = this.nested(next);
        if (!right) return null;
        left = { ...this.node(first, this.previous()), kind: 'Logical', operator, left, right };
      }
      return left;
    });
  }

  // notExpr = "nahi" notExpr | comparison
  private parseNot(): Expr | null {
    if (!this.at('nahi')) return this.withOwnDepth(() => this.parseComparison());
    return this.nested(() => {
      const first = this.advance();
      const operand = this.parseNot();
      if (!operand) return null;
      return { ...this.node(first, this.previous()), kind: 'Unary', operator: 'nahi', operand };
    });
  }

  // comparison = additive [ compareOp additive ]
  private parseComparison(): Expr | null {
    const first = this.current();
    const left = this.parseAdditive();
    const operator = COMPARE_OPERATORS.find((candidate) => this.at(candidate));
    if (!left || !operator) return left;
    if (!this.wrapLeft()) return null;
    this.advance();
    const right = this.nested(() => this.parseAdditive());
    if (!right) return null;
    if (COMPARE_OPERATORS.some((candidate) => this.at(candidate))) {
      this.report('E204', this.current().span);
      this.needsRecovery = true;
      return null;
    }
    return { ...this.node(first, this.previous()), kind: 'Binary', operator, left, right };
  }

  // additive = term { ( "+" | "-" ) term }
  private parseAdditive(): Expr | null {
    return this.parseArithmetic(['+', '-'], () => this.parseTerm());
  }

  // term = unary { ( "*" | "/" | "%" ) unary }
  private parseTerm(): Expr | null {
    return this.parseArithmetic(['*', '/', '%'], () => this.parseUnary());
  }

  private parseArithmetic(
    operators: readonly Binary['operator'][],
    next: () => Expr | null,
  ): Expr | null {
    return this.withOwnDepth(() => {
      const first = this.current();
      let left = next();
      // Wrapping the tree built so far as the new left side makes the operators left-associative.
      while (left) {
        const operator = operators.find((candidate) => this.at(candidate));
        if (!operator) break;
        if (!this.wrapLeft()) return null;
        this.advance();
        const right = this.nested(next);
        if (!right) return null;
        left = { ...this.node(first, this.previous()), kind: 'Binary', operator, left, right };
      }
      return left;
    });
  }

  // unary = "-" unary | postfix
  private parseUnary(): Expr | null {
    if (!this.at('-')) return this.parsePostfix();
    return this.nested(() => {
      const first = this.advance();
      const operand = this.parseUnary();
      if (!operand) return null;
      return { ...this.node(first, this.previous()), kind: 'Unary', operator: '-', operand };
    });
  }

  // postfix = primary { "[" expression "]" }
  private parsePostfix(): Expr | null {
    return this.withOwnDepth(() => {
      const first = this.current();
      let array = this.nested(() => this.parsePrimary());
      while (array && this.at('[')) {
        if (!this.wrapLeft()) return null;
        this.advance();
        const index = this.nested(() => this.parseExpression());
        if (!index || !this.expect(']')) return null;
        array = { ...this.node(first, this.previous()), kind: 'Index', array, index };
      }
      return array;
    });
  }

  private parsePrimary(): Expr | null {
    const token = this.current();
    switch (token.kind) {
      case 'integer':
      case 'decimal': {
        if (typeof token.value !== 'number') throw new Error('Compiler bug: number has no value');
        this.advance();
        const kind = token.kind === 'integer' ? 'IntLit' : 'DecimalLit';
        return { ...this.node(token, token), kind, value: token.value };
      }
      case 'string':
        if (typeof token.value !== 'string') throw new Error('Compiler bug: text has no value');
        this.advance();
        return { ...this.node(token, token), kind: 'StringLit', value: token.value };
      case 'identifier':
        this.advance();
        if (this.at('(')) return this.parseCall(token);
        return { ...this.node(token, token), kind: 'Name', name: token.lexeme };
      case 'keyword':
        return this.parseKeywordValue(token);
      case 'punctuation':
        if (this.at('(')) return this.parseParenthesized();
        if (this.at('[')) return this.parseArrayLiteral();
        return this.fail('<expression>');
      case 'operator':
      case 'eof':
      case 'error':
        return this.fail('<expression>');
    }
  }

  // "sahi" | "galat" | cast
  private parseKeywordValue(token: Token): Expr | null {
    switch (token.canonical) {
      case 'sahi':
      case 'galat':
        this.advance();
        return { ...this.node(token, token), kind: 'BoolLit', value: token.canonical === 'sahi' };
      case 'number':
      case 'decimal':
      case 'text': {
        this.advance();
        if (!this.expect('(')) return null;
        const value = this.parseExpression();
        if (!value || !this.expect(')')) return null;
        return { ...this.node(token, this.previous()), kind: 'Cast', to: token.canonical, value };
      }
      case undefined:
      default:
        return this.fail('<expression>');
    }
  }

  // call = IDENT "(" [ expression { "," expression } ] ")"
  private parseCall(callee: Token): Call | null {
    this.advance();
    const args = this.at(')') ? [] : this.parseList(() => this.parseExpression());
    if (!args || !this.expect(')')) return null;
    const base = this.node(callee, this.previous());
    return { ...base, kind: 'Call', callee: callee.lexeme, calleeSpan: callee.span, args };
  }

  /** Parentheses add no node. The node around them includes them, because it starts at `(`. */
  private parseParenthesized(): Expr | null {
    this.advance();
    const inner = this.parseExpression();
    return inner && this.expect(')') && inner;
  }

  // arrayLit = "[" expression { "," expression } "]"
  private parseArrayLiteral(): Expr | null {
    const first = this.advance();
    const elements = this.parseList(() => this.parseExpression());
    if (!elements || !this.expect(']')) return null;
    return { ...this.node(first, this.previous()), kind: 'ArrayLit', elements };
  }

  /** One or more items with commas between them. */
  private parseList<Item>(parseItem: () => Item | null): Item[] | null {
    const items: Item[] = [];
    do {
      if (items.length > 0) this.advance();
      const item = parseItem();
      if (!item) return null;
      items.push(item);
    } while (this.at(','));
    return items;
  }

  // ---- Nesting limit ----

  /** Parses a node, or a pair of parentheses, one level below the current one. */
  private nested<Node>(parse: () => Node | null): Node | null {
    if (!this.reach(this.level + 1)) return null;
    this.level++;
    const node = parse();
    this.level--;
    return node;
  }

  /**
   * Makes room for an operator on top of its finished left side, which moves down one level.
   * Loops need this, because `1 + 1 + 1` builds a high tree without any recursion.
   */
  private wrapLeft(): boolean {
    return this.reach(this.deepest + 1);
  }

  /** Tracks the deepest level of one expression apart from the expressions before it. */
  private withOwnDepth(parse: () => Expr | null): Expr | null {
    const outer = this.deepest;
    this.deepest = this.level;
    const expr = parse();
    this.deepest = Math.max(outer, this.deepest);
    return expr;
  }

  /** Records a level. If it passes the limit, reports that and jumps to the end of the source. */
  private reach(level: number): boolean {
    if (level > MAX_LEVELS) {
      this.report('E206', this.current().span, { limit: String(MAX_LEVELS) });
      this.isStopped = true;
      this.needsRecovery = true;
      this.position = this.tokens.length - 1;
      return false;
    }
    this.deepest = Math.max(this.deepest, level);
    return true;
  }

  // ---- Reading tokens ----

  private current(): Token {
    return this.tokens[this.position];
  }

  private previous(): Token {
    return this.tokens[this.position - 1];
  }

  /** Whether the current token is this symbol, or any spelling of this keyword. */
  private at(text: string): boolean {
    const { canonical, lexeme } = this.current();
    return (canonical ?? lexeme) === text;
  }

  /** Returns the current token and moves on. Never moves past `eof`. */
  private advance(): Token {
    const token = this.current();
    if (token.kind !== 'eof') this.position++;
    return token;
  }

  private expect(text: string): Token | null {
    return this.at(text) ? this.advance() : this.fail(text);
  }

  private expectName(): Token | null {
    return this.current().kind === 'identifier' ? this.advance() : this.fail('<name>');
  }

  // ---- Errors ----

  /** Reports E201 at the current token. */
  private fail(expected: string, suggestion?: string): null {
    const { id, kind, lexeme, span } = this.current();
    this.needsRecovery = true;
    // The lexer already reported a bad token, and its absence is probably what broke the
    // statement. Reporting that too would show two errors for one mistake.
    const hasBadToken = this.errorTokenIds.some(
      (errorId) => errorId >= this.statementStart && errorId < id,
    );
    if (!hasBadToken) {
      const found = kind === 'eof' ? '<eof>' : lexeme;
      this.report('E201', span, { expected, found }, suggestion);
    }
    return null;
  }

  private report(
    code: string,
    span: Span,
    args: Record<string, string> = {},
    suggestion?: string,
  ): void {
    if (this.isStopped) return; // missing tokens after E206 are not the user's mistake
    this.diagnostics.push({
      code,
      severity: 'error',
      phase: 'parser',
      span,
      args,
      ...(suggestion !== undefined && { suggestion }),
    });
  }

  /** Skips to a place where a new statement can start, so one mistake is reported once. */
  private recover(): void {
    this.needsRecovery = false;
    for (;;) {
      const { kind, canonical } = this.current();
      if (kind === 'eof' || this.at('}') || STATEMENT_KEYWORDS.has(canonical ?? '')) return;
      if (this.at('{')) {
        // Parse the block, or its `}` would look like it closes something else.
        this.parseBlock();
        this.needsRecovery = false;
        return;
      }
      if (this.advance().lexeme === ';') return;
    }
  }

  /**
   * After an error before the block of `agar`, `jabtak`, `phirse` or `scene`, skips to the block
   * and parses it, so errors inside it are found. `;` and `rakho` cannot end the search as they
   * do in recover(), because both are normal in a `phirse` header.
   */
  private skipBrokenHeader(): null {
    for (;;) {
      const { kind, canonical } = this.current();
      const startsStatement = canonical !== 'rakho' && STATEMENT_KEYWORDS.has(canonical ?? '');
      if (kind === 'eof' || this.at('}') || startsStatement) break;
      if (this.at('{')) {
        this.needsRecovery = false;
        this.parseBlock();
        return null;
      }
      this.advance();
    }
    this.needsRecovery = false;
    return null;
  }

  /** The fields every node has. This is what ties a tree node to its source and tokens. */
  private node(first: Token, last: Token): AstBase {
    const { start, line, column } = first.span;
    return {
      id: this.nextNodeId++,
      span: { start, end: last.span.end, line, column },
      firstToken: first.id,
      lastToken: last.id,
    };
  }
}

function baseTypeOf(token: Token): BaseType | null {
  switch (token.canonical) {
    case 'number':
    case 'decimal':
    case 'text':
    case 'yesno':
      return token.canonical;
    case undefined:
    default:
      return null;
  }
}
