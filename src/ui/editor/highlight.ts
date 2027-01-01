import { lex } from '../../compiler/lexer/lexer';
import type { Token } from '../../compiler/shared/types';

/** From `startIndex` up to the next piece. `scopes` is a name that the colour themes use. */
export interface Piece {
  startIndex: number;
  scopes: string;
}

interface HighlightedLine {
  pieces: Piece[];
  endsInComment: boolean; // a block comment goes on in the next line
}

/**
 * Splits one line into coloured pieces. It asks the real lexer instead of describing the language
 * a second time with patterns, so the colours always agree with what the compiler reads.
 */
export function highlightLine(line: string, startsInComment: boolean): HighlightedLine {
  const pieces: Piece[] = [];
  let position = 0;
  if (startsInComment) {
    pieces.push({ startIndex: 0, scopes: 'comment' });
    const close = line.indexOf('*/');
    if (close === -1) return { pieces, endsInComment: true };
    position = close + 2;
  }

  const codeStart = position;
  let endsInComment = false;
  for (const token of lex(line.slice(codeStart)).tokens) {
    const start = codeStart + token.span.start;
    pieces.push(...skippedPieces(line.slice(position, start), position));
    position = codeStart + token.span.end;
    if (token.kind === 'eof') break;
    if (token.lexeme.startsWith('"')) pieces.push(...textPieces(token.lexeme, start));
    else pieces.push({ startIndex: start, scopes: scopeOf(token) });
    // The lexer saw only this line, so the comment may well be closed in a later one.
    if (isOpenComment(token)) endsInComment = true;
  }
  return { pieces, endsInComment };
}

/** What the lexer leaves out between two tokens: spaces, and then perhaps comments. */
function skippedPieces(skipped: string, startIndex: number): Piece[] {
  if (skipped === '') return [];
  const spaces = { startIndex, scopes: '' };
  const comment = skipped.search(/\S/);
  if (comment === -1) return [spaces];
  return [spaces, { startIndex: startIndex + comment, scopes: 'comment' }];
}

/** A text, with the escapes in it. A text that is not closed yet looks the same. */
function textPieces(lexeme: string, start: number): Piece[] {
  const pieces = [{ startIndex: start, scopes: 'string' }];
  for (const { index, 0: escape } of lexeme.matchAll(/\\./gu)) {
    pieces.push({ startIndex: start + index, scopes: 'string.escape' });
    pieces.push({ startIndex: start + index + escape.length, scopes: 'string' });
  }
  return pieces;
}

function scopeOf(token: Token): string {
  switch (token.kind) {
    case 'integer':
    case 'decimal':
      return 'number';
    case 'error':
      return isOpenComment(token) ? 'comment' : 'invalid';
    case 'keyword':
    case 'identifier':
    case 'string':
    case 'operator':
    case 'punctuation':
    case 'eof':
      return token.kind;
  }
}

function isOpenComment({ kind, lexeme }: Token): boolean {
  return kind === 'error' && lexeme.startsWith('/*');
}
