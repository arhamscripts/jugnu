import { describe, expect, it } from 'vitest';
import { lex } from './lexer';

const kindsAndLexemes = (source: string) =>
  lex(source).tokens.map((token) => [token.kind, token.lexeme]);

describe('tokens', () => {
  it('splits bolo(2 + 3); into tokens', () => {
    const { tokens, diagnostics } = lex('bolo(2 + 3);');
    expect(diagnostics).toEqual([]);
    expect(tokens.map((token) => [token.kind, token.lexeme])).toEqual([
      ['keyword', 'bolo'],
      ['punctuation', '('],
      ['integer', '2'],
      ['operator', '+'],
      ['integer', '3'],
      ['punctuation', ')'],
      ['punctuation', ';'],
      ['eof', ''],
    ]);
    expect(tokens.map((token) => token.id)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('keeps both the canonical keyword and the spelling the user typed', () => {
    expect(lex('bol').tokens[0]).toMatchObject({ kind: 'keyword', lexeme: 'bol', canonical: 'bolo' });
  });

  it('matches the longest word, so a keyword inside a name is not a keyword', () => {
    expect(kindsAndLexemes('bolox Bolo _bol1')).toEqual([
      ['identifier', 'bolox'],
      ['identifier', 'Bolo'],
      ['identifier', '_bol1'],
      ['eof', ''],
    ]);
  });

  it('gives an empty program only an eof token', () => {
    expect(lex('').tokens).toEqual([
      { id: 0, kind: 'eof', lexeme: '', span: { start: 0, end: 0, line: 1, column: 1 } },
    ]);
  });
});

describe('positions', () => {
  it('counts lines at \\n, treats \\r as whitespace and counts a tab as one column', () => {
    const { tokens } = lex('bolo\r\n\t12\n');
    expect(tokens.map((token) => token.span)).toEqual([
      { start: 0, end: 4, line: 1, column: 1 },
      { start: 7, end: 9, line: 2, column: 2 },
      { start: 10, end: 10, line: 3, column: 1 },
    ]);
  });
});

describe('numbers', () => {
  it('accepts the largest number', () => {
    const { tokens, diagnostics } = lex('2147483647');
    expect(tokens[0]).toMatchObject({ kind: 'integer', value: 2147483647 });
    expect(diagnostics).toEqual([]);
  });

  it('reports E104 for a number that is too large', () => {
    const { tokens, diagnostics } = lex('2147483648');
    expect(tokens[0]).toMatchObject({ kind: 'error', lexeme: '2147483648' });
    expect(diagnostics).toMatchObject([
      { code: 'E104', phase: 'lexer', args: { text: '2147483648', max: '2147483647' } },
    ]);
  });

  it('reports E103 once for a number followed by letters', () => {
    const { tokens, diagnostics } = lex('12abc');
    expect(tokens.map((token) => token.kind)).toEqual(['error', 'eof']);
    expect(diagnostics).toMatchObject([{ code: 'E103', args: { text: '12abc' } }]);
  });
});

describe('unknown characters', () => {
  it('reports E101 where the character is, and keeps reading', () => {
    const { tokens, diagnostics } = lex('2 @ 3');
    expect(tokens.map((token) => token.kind)).toEqual(['integer', 'error', 'integer', 'eof']);
    expect(diagnostics).toMatchObject([
      { code: 'E101', args: { text: '@' }, span: { start: 2, end: 3, line: 1, column: 3 } },
    ]);
  });

  it('treats an emoji as one character, although JavaScript stores it as two units', () => {
    const { diagnostics } = lex('🔥');
    expect(diagnostics).toMatchObject([{ args: { text: '🔥' }, span: { start: 0, end: 2 } }]);
  });
});
