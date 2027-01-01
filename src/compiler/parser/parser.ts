import type {
  AstBase,
  Diagnostic,
  Expr,
  ParseResult,
  Program,
  Stmt,
  Token,
} from '../shared/types';

/** Builds the syntax tree. `allTokens` must be the lexer's full list, ending with `eof`. */
export function parse(allTokens: readonly Token[]): ParseResult {
  return new Parser(allTokens).parseProgram();
}

/**
 * Recursive descent: one method per grammar rule in SPEC section 4.
 * A method that fails reports its error and returns null, and its callers pass the null up to
 * parseProgram, which recovers.
 */
class Parser {
  private readonly tokens: readonly Token[]; // without error tokens
  private readonly diagnostics: Diagnostic[] = [];
  private position = 0;
  private nextNodeId = 1;

  constructor(private readonly allTokens: readonly Token[]) {
    this.tokens = allTokens.filter((token) => token.kind !== 'error');
  }

  // program = { statement } EOF
  parseProgram(): ParseResult {
    const first = this.current();
    const items: Stmt[] = [];
    while (this.current().kind !== 'eof') {
      const statement = this.parseStatement();
      if (statement) items.push(statement);
      else this.recover();
    }
    const program: Program = { ...this.node(first, this.current()), kind: 'Program', items };
    return { program, diagnostics: this.diagnostics };
  }

  // statement = printStmt
  private parseStatement(): Stmt | null {
    if (this.current().canonical === 'bolo') return this.parsePrint();
    return this.fail('<statement>');
  }

  // printStmt = "bolo" "(" expression ")" ";"
  private parsePrint(): Stmt | null {
    const first = this.advance();
    if (!this.expect('(')) return null;
    const value = this.parseAdditive();
    if (!value) return null;
    if (!this.expect(')')) return null;
    const last = this.expect(';');
    if (!last) return null;
    return { ...this.node(first, last), kind: 'Print', args: [value] };
  }

  // additive = primary { "+" primary }
  private parseAdditive(): Expr | null {
    let left = this.parsePrimary();
    // Wrapping the tree built so far as the new left side makes `+` left-associative.
    while (left && this.current().lexeme === '+') {
      this.advance();
      const right = this.parsePrimary();
      if (!right) return null;
      const first = this.allTokens[left.firstToken];
      const last = this.allTokens[right.lastToken];
      left = { ...this.node(first, last), kind: 'Binary', operator: '+', left, right };
    }
    return left;
  }

  // primary = INTEGER
  private parsePrimary(): Expr | null {
    const token = this.current();
    if (token.kind !== 'integer') return this.fail('<expression>');
    if (typeof token.value !== 'number') throw new Error('Compiler bug: integer without a value');
    this.advance();
    return { ...this.node(token, token), kind: 'IntLit', value: token.value };
  }

  private current(): Token {
    return this.tokens[this.position];
  }

  /** Returns the current token and moves on. Never moves past `eof`. */
  private advance(): Token {
    const token = this.current();
    if (token.kind !== 'eof') this.position++;
    return token;
  }

  private expect(lexeme: string): Token | null {
    return this.current().lexeme === lexeme ? this.advance() : this.fail(lexeme);
  }

  private fail(expected: string): null {
    const { kind, lexeme, span } = this.current();
    this.diagnostics.push({
      code: 'E201',
      severity: 'error',
      phase: 'parser',
      span,
      args: { expected, found: kind === 'eof' ? '<eof>' : lexeme },
    });
    return null;
  }

  /** Skips to a place where a new statement can start, so one mistake is reported once. */
  private recover(): void {
    while (this.current().kind !== 'eof' && this.current().canonical !== 'bolo') {
      if (this.advance().lexeme === ';') return;
    }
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
