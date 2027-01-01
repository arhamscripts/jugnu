import { describe, expect, it } from 'vitest';
import { lex } from '../../compiler/lexer/lexer';
import { linesOf } from './lines';

const SOURCE = 'rakho x = 5;\n\n  bolo(x); // 🙂\n';

describe('linesOf', () => {
  it('finds the line and column of an offset', () => {
    const { placeOf } = linesOf(SOURCE);
    expect(placeOf(0)).toEqual({ lineNumber: 1, column: 1 });
    expect(placeOf(12)).toEqual({ lineNumber: 1, column: 13 }); // behind the `;`
    expect(placeOf(13)).toEqual({ lineNumber: 2, column: 1 });
    expect(placeOf(SOURCE.indexOf('bolo'))).toEqual({ lineNumber: 3, column: 3 });
    expect(placeOf(SOURCE.length)).toEqual({ lineNumber: 4, column: 1 });
  });

  it.each([
    ['\\n', SOURCE],
    ['\\r\\n', SOURCE.replaceAll('\n', '\r\n')],
  ])('agrees with the positions of the compiler when lines end in %s', (_, source) => {
    const { placeOf, offsetOf } = linesOf(source);
    for (const { span } of lex(source).tokens) {
      const place = placeOf(span.start);
      expect(place).toEqual({ lineNumber: span.line, column: span.column });
      expect(offsetOf(place)).toBe(span.start);
    }
  });

  it('begins a new line after a single \\r, as Monaco does', () => {
    const { placeOf, offsetOf } = linesOf('a\rb');
    expect(placeOf(2)).toEqual({ lineNumber: 2, column: 1 });
    expect(offsetOf({ lineNumber: 2, column: 1 })).toBe(2);
  });

  it('stays inside the text when the place does not exist', () => {
    const { placeOf, offsetOf } = linesOf('ab\r\ncd');
    expect(placeOf(-5)).toEqual({ lineNumber: 1, column: 1 });
    expect(placeOf(3)).toEqual({ lineNumber: 1, column: 3 }); // between `\r` and `\n`
    expect(placeOf(99)).toEqual({ lineNumber: 2, column: 3 });
    expect(offsetOf({ lineNumber: 1, column: 50 })).toBe(2);
    expect(offsetOf({ lineNumber: 9, column: 1 })).toBe(4);
    expect(linesOf('').placeOf(0)).toEqual({ lineNumber: 1, column: 1 });
  });
});
