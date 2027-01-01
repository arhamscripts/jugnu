import type { Diagnostic, Span, Token } from '../shared/types';
import { keywords } from './keywords';

export interface LexResult {
  tokens: Token[];
  diagnostics: Diagnostic[];
}

const MAX_INTEGER = 2147483647;

// These are called with '' at the end of the source, which matches none of them.
const isWhitespace = (char: string) => /^[ \t\r\n]$/.test(char);
const isDigit = (char: string) => /^[0-9]$/.test(char);
const isNameStart = (char: string) => /^[A-Za-z_]$/.test(char);
const isNamePart = (char: string) => isNameStart(char) || isDigit(char);

/** Turns source text into tokens. Bad text becomes an `error` token, so reading never stops. */
export function lex(source: string): LexResult {
  const tokens: Token[] = [];
  const diagnostics: Diagnostic[] = [];
  let position = 0;
  let line = 1;
  let lineStart = 0;

  /** The position after every character from `from` that passes the test. */
  function endOfRun(from: number, belongs: (char: string) => boolean): number {
    let end = from;
    while (belongs(source.charAt(end))) end++;
    return end;
  }

  /** Adds the text from `position` to `end` as a token and moves past it. */
  function addToken(
    kind: Token['kind'],
    end: number,
    extra: Pick<Token, 'canonical' | 'value'> = {},
  ): void {
    const span: Span = { start: position, end, line, column: position - lineStart + 1 };
    tokens.push({ id: tokens.length, kind, lexeme: source.slice(position, end), ...extra, span });
    position = end;
  }

  function addError(code: string, end: number, args: Record<string, string> = {}): void {
    addToken('error', end);
    const { lexeme, span } = tokens[tokens.length - 1];
    diagnostics.push({
      code,
      severity: 'error',
      phase: 'lexer',
      span,
      args: { text: lexeme, ...args },
    });
  }

  function readNumber(): void {
    const end = endOfRun(position, isDigit);
    if (isNameStart(source.charAt(end))) {
      // Take the letters too, so `12abc` is one error and not an error plus a name.
      addError('E103', endOfRun(end, isNamePart));
      return;
    }
    const value = Number(source.slice(position, end));
    if (value > MAX_INTEGER) addError('E104', end, { max: String(MAX_INTEGER) });
    else addToken('integer', end, { value });
  }

  function readWord(): void {
    // Read the whole word before looking it up, so `bolox` is a name and not `bolo` plus `x`.
    const end = endOfRun(position, isNamePart);
    const canonical = keywords.get(source.slice(position, end));
    if (canonical === undefined) addToken('identifier', end);
    else addToken('keyword', end, { canonical });
  }

  while (position < source.length) {
    const char = source.charAt(position);
    if (isWhitespace(char)) {
      position++;
      if (char === '\n') {
        line++;
        lineStart = position;
      }
    } else if (isDigit(char)) {
      readNumber();
    } else if (isNameStart(char)) {
      readWord();
    } else if (char === '+') {
      addToken('operator', position + 1);
    } else if (char === '(' || char === ')' || char === ';') {
      addToken('punctuation', position + 1);
    } else {
      // An emoji takes two string units. Splitting it would report two broken characters.
      const isWide = (source.codePointAt(position) ?? 0) > 0xffff;
      addError('E101', position + (isWide ? 2 : 1));
    }
  }

  addToken('eof', position);
  return { tokens, diagnostics };
}
