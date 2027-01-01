import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { keywords } from './keywords';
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

describe('keywords', () => {
  it('accepts every spelling in the SPEC table', () => {
    const spec = readFileSync(new URL('../../../SPEC.md', import.meta.url), 'utf8');
    const table = spec.slice(spec.indexOf('### 3.1'), spec.indexOf('### 3.2'));
    const fromSpec = new Map<string, string>();
    for (const [, canonical, others] of table.matchAll(/^\| `(\w+)` \| ([^|]*)\|/gm)) {
      fromSpec.set(canonical, canonical);
      for (const [, spelling] of others.matchAll(/`(\w+)`/g)) fromSpec.set(spelling, canonical);
    }
    expect(fromSpec.size).toBeGreaterThan(19);
    expect(new Map(keywords)).toEqual(fromSpec);
  });

  it('does not treat `or` as a keyword', () => {
    expect(lex('or').tokens[0].kind).toBe('identifier');
  });
});

describe('operators', () => {
  it('matches the longest operator', () => {
    expect(kindsAndLexemes('<= < == = != >= >').slice(0, -1).map(([, lexeme]) => lexeme)).toEqual([
      '<=', '<', '==', '=', '!=', '>=', '>',
    ]);
    expect(lex('<==').tokens.map((token) => token.lexeme)).toEqual(['<=', '=', '']);
  });

  it('reports E101 for a lone !', () => {
    expect(lex('!x').diagnostics).toMatchObject([{ code: 'E101', args: { text: '!' } }]);
  });
});

describe('decimals', () => {
  it('reads a decimal as one token', () => {
    expect(lex('2.50').tokens[0]).toMatchObject({ kind: 'decimal', lexeme: '2.50', value: 2.5 });
  });

  it('reports E103 for a decimal followed by letters', () => {
    expect(lex('2.5abc').diagnostics).toMatchObject([{ code: 'E103', args: { text: '2.5abc' } }]);
  });

  it('needs digits after the point', () => {
    const { tokens, diagnostics } = lex('3.');
    expect(tokens[0]).toMatchObject({ kind: 'integer', value: 3 });
    expect(diagnostics).toMatchObject([{ code: 'E101', args: { text: '.' } }]);
  });
});

describe('text', () => {
  it('turns escapes into the characters they stand for', () => {
    const { tokens, diagnostics } = lex(String.raw`"a\n\t\"\\b"`);
    expect(diagnostics).toEqual([]);
    expect(tokens[0]).toMatchObject({ kind: 'string', value: 'a\n\t"\\b' });
  });

  it('keeps comment marks and emoji inside text', () => {
    expect(lex('"// 🔥 /*"').tokens[0]).toMatchObject({ kind: 'string', value: '// 🔥 /*' });
  });

  it('reports E102 when the line ends first, and reads the next line normally', () => {
    const { tokens, diagnostics } = lex('"abc\r\nbolo');
    expect(tokens.map((token) => [token.kind, token.lexeme])).toEqual([
      ['error', '"abc'],
      ['keyword', 'bolo'],
      ['eof', ''],
    ]);
    expect(diagnostics).toMatchObject([{ code: 'E102', span: { start: 0, line: 1 } }]);
  });

  it('reports E102 when a backslash is the last character', () => {
    expect(lex('"abc\\').diagnostics.map((error) => error.code)).toEqual(['E102']);
  });

  it('reports E106 at each invalid escape', () => {
    const { tokens, diagnostics } = lex(String.raw`"a\qb\z"`);
    expect(tokens.map((token) => token.kind)).toEqual(['error', 'eof']);
    expect(diagnostics).toMatchObject([
      { code: 'E106', args: { text: String.raw`\q` }, span: { start: 2, end: 4, column: 3 } },
      { code: 'E106', args: { text: String.raw`\z` }, span: { start: 5, end: 7 } },
    ]);
  });
});

describe('comments', () => {
  it('skips both kinds and keeps counting lines', () => {
    const { tokens, diagnostics } = lex('// one\n/* two\nthree */ bolo / 2');
    expect(diagnostics).toEqual([]);
    expect(tokens.map((token) => token.lexeme)).toEqual(['bolo', '/', '2', '']);
    expect(tokens[0].span).toMatchObject({ line: 3, column: 10 });
  });

  it('does not nest block comments', () => {
    expect(lex('/* /* */ 5').tokens[0].lexeme).toBe('5');
  });

  it('reports E105 where an unclosed comment starts', () => {
    const { tokens, diagnostics } = lex('5\n/* abc\n');
    expect(tokens.map((token) => token.kind)).toEqual(['integer', 'error', 'eof']);
    expect(diagnostics).toMatchObject([{ code: 'E105', span: { start: 2, end: 4, line: 2 } }]);
    expect(tokens[2].span.line).toBe(3);
  });
});
