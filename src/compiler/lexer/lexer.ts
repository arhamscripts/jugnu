import type { Diagnostic, Span, Token } from '../shared/types';
import { keywords } from './keywords';

export interface LexResult {
  tokens: Token[];
  diagnostics: Diagnostic[];
}

const MAX_INTEGER = 2147483647;
const LONG_OPERATORS = ['==', '!=', '<=', '>='];
const ESCAPES: ReadonlyMap<string, string> = new Map([
  ['n', '\n'],
  ['t', '\t'],
  ['"', '"'],
  ['\\', '\\'],
]);

// These are called with '' at the end of the source, which matches none of them.
const isWhitespace = (char: string) => /^[ \t\r\n]$/.test(char);
const isDigit = (char: string) => /^[0-9]$/.test(char);
const isNameStart = (char: string) => /^[A-Za-z_]$/.test(char);
const isNamePart = (char: string) => isNameStart(char) || isDigit(char);
const isOperator = (char: string) => /^[-+*/%=<>]$/.test(char);
const isPunctuation = (char: string) => /^[(){}[\],;:]$/.test(char);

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

  /** The whole character at an index. An emoji takes two string units and must not be split. */
  function characterAt(index: number): string {
    const code = source.codePointAt(index);
    return code === undefined ? '' : String.fromCodePoint(code);
  }

  function moveTo(end: number): void {
    for (; position < end; position++) {
      if (source.charAt(position) === '\n') {
        line++;
        lineStart = position + 1;
      }
    }
  }

  /** A span on the current line. */
  function spanOf(start: number, end: number): Span {
    return { start, end, line, column: start - lineStart + 1 };
  }

  /** Adds the text from `position` to `end` as a token and moves past it. */
  function addToken(
    kind: Token['kind'],
    end: number,
    extra: Pick<Token, 'canonical' | 'value'> = {},
  ): void {
    const lexeme = source.slice(position, end);
    tokens.push({ id: tokens.length, kind, lexeme, ...extra, span: spanOf(position, end) });
    moveTo(end);
  }

  function report(code: string, span: Span, args: Record<string, string> = {}): void {
    diagnostics.push({ code, severity: 'error', phase: 'lexer', span, args });
  }

  /** Reports the text from `position` to `end` and keeps it as one error token. */
  function addError(code: string, end: number, args: Record<string, string> = {}): void {
    report(code, spanOf(position, end), { text: source.slice(position, end), ...args });
    addToken('error', end);
  }

  function readNumber(): void {
    let end = endOfRun(position, isDigit);
    const isDecimal = source.charAt(end) === '.' && isDigit(source.charAt(end + 1));
    if (isDecimal) end = endOfRun(end + 1, isDigit);

    if (isNameStart(source.charAt(end))) {
      // Take the letters too, so `12abc` is one error and not an error plus a name.
      addError('E103', endOfRun(end, isNamePart));
      return;
    }
    const value = Number(source.slice(position, end));
    if (isDecimal) addToken('decimal', end, { value });
    else if (value > MAX_INTEGER) addError('E104', end, { max: String(MAX_INTEGER) });
    else addToken('integer', end, { value });
  }

  function readWord(): void {
    // Read the whole word before looking it up, so `bolox` is a name and not `bolo` plus `x`.
    const end = endOfRun(position, isNamePart);
    const canonical = keywords.get(source.slice(position, end));
    if (canonical === undefined) addToken('identifier', end);
    else addToken('keyword', end, { canonical });
  }

  function readText(): void {
    const errorsBefore = diagnostics.length;
    let value = '';
    let end = position + 1;
    while (source.charAt(end) !== '"') {
      const char = source.charAt(end);
      if (char === '' || char === '\n' || char === '\r') {
        report('E102', spanOf(position, end));
        addToken('error', end);
        return;
      }
      if (char !== '\\') {
        value += char;
        end++;
        continue;
      }
      const escaped = characterAt(end + 1);
      const replacement = ESCAPES.get(escaped);
      const isLineEnd = escaped === '' || escaped === '\n' || escaped === '\r';
      if (replacement !== undefined) value += replacement;
      else if (!isLineEnd) {
        report('E106', spanOf(end, end + 1 + escaped.length), { text: `\\${escaped}` });
      }
      // A line end is left for the next turn of the loop, which reports the unclosed text.
      end += isLineEnd ? 1 : 1 + escaped.length;
    }
    const isValid = diagnostics.length === errorsBefore;
    if (isValid) addToken('string', end + 1, { value });
    else addToken('error', end + 1);
  }

  function skipLineComment(): void {
    const end = source.indexOf('\n', position);
    moveTo(end === -1 ? source.length : end);
  }

  function skipBlockComment(): void {
    const close = source.indexOf('*/', position + 2);
    if (close !== -1) {
      moveTo(close + 2);
      return;
    }
    // Point at the opening mark only. Underlining the rest of the file would not help.
    report('E105', spanOf(position, position + 2));
    addToken('error', source.length);
  }

  while (position < source.length) {
    const char = source.charAt(position);
    const pair = source.slice(position, position + 2);
    if (isWhitespace(char)) moveTo(position + 1);
    else if (pair === '//') skipLineComment();
    else if (pair === '/*') skipBlockComment();
    else if (isDigit(char)) readNumber();
    else if (isNameStart(char)) readWord();
    else if (char === '"') readText();
    else if (LONG_OPERATORS.includes(pair)) addToken('operator', position + 2);
    else if (isOperator(char)) addToken('operator', position + 1);
    else if (isPunctuation(char)) addToken('punctuation', position + 1);
    else addError('E101', position + characterAt(position).length);
  }

  addToken('eof', position);
  return { tokens, diagnostics };
}
