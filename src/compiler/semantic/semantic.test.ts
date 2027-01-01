import { describe, expect, it } from 'vitest';
import { parseSource } from '../../../tests/support/phases';
import { childNodes } from '../parser/childNodes';
import { analyze } from './analyze';
import { formatType } from './formatType';

const numberType = { kind: 'base', name: 'number' };

describe('analyze', () => {
  it('gives every expression in bolo(2 + 3); the type number', () => {
    const program = parseSource('bolo(2 + 3);');
    const print = childNodes(program)[0];
    const sum = childNodes(print)[0];
    const { types, diagnostics } = analyze(program);

    expect(diagnostics).toEqual([]);
    for (const expr of [sum, ...childNodes(sum)]) {
      expect(types.get(expr.id)).toEqual(numberType);
    }
    // Statements do not have a value, so they do not have a type.
    expect(types.size).toBe(3);
    expect(types.has(print.id)).toBe(false);
  });

  it('starts with one global scope and no symbols', () => {
    const { scopes, symbols, bindings } = analyze(parseSource('bolo(1);'));
    expect(scopes).toEqual([{ id: 0, parentId: null, kind: 'global', symbolIds: [] }]);
    expect(symbols).toEqual([]);
    expect(bindings.size).toBe(0);
  });

  it('accepts an empty program', () => {
    expect(analyze(parseSource('')).types.size).toBe(0);
  });
});

/** Each error as its code and the source text it points at. */
function errorsIn(source: string): string[] {
  return analyze(parseSource(source)).diagnostics.map(
    ({ code, span }) => `${code} ${source.slice(span.start, span.end)}`,
  );
}

function typeOfFirst(source: string): string | undefined {
  const program = parseSource(`bolo(${source});`);
  const type = analyze(program).types.get(childNodes(childNodes(program)[0])[0].id);
  return type && formatType(type);
}

describe('operators', () => {
  it.each([
    ['1 + 2', 'number'],
    ['1 + 2.0', 'decimal'],
    ['1.5 / 2', 'decimal'],
    ['7 % 2', 'number'],
    ['"a" + "b"', 'text'],
    ['-1.5', 'decimal'],
    ['1 < 2.5', 'yesno'],
    ['"a" == "b"', 'yesno'],
    ['sahi != galat', 'yesno'],
    ['sahi aur nahi galat', 'yesno'],
    ['number(2.5)', 'number'],
    ['decimal(2)', 'decimal'],
    ['text(sahi)', 'text'],
  ])('%s is %s', (source, type) => {
    expect(errorsIn(`bolo(${source});`)).toEqual([]);
    expect(typeOfFirst(source)).toBe(type);
  });

  it.each([
    '1 + "a"', '"a" - "b"', 'sahi + 1', '7.0 % 2', '-"a"', '"a" < "b"', 'sahi < galat',
    '1 == "a"', '1 aur sahi', 'nahi 1',
  ])('reports E304 for %s', (source) => {
    expect(errorsIn(`bolo(${source});`)).toEqual([`E304 ${source}`]);
  });

  it('says which operator and types were used', () => {
    expect(analyze(parseSource('bolo(1 + "a");')).diagnostics[0].args).toEqual({
      operator: '+',
      types: 'number, text',
    });
  });

  it('reports one error for one mistake, even inside a bigger expression', () => {
    expect(errorsIn('bolo(-(1 + "a") * 2 < 5);')).toEqual(['E304 1 + "a"']);
  });
});

describe('conversions', () => {
  it('marks only the number that must become a decimal', () => {
    const program = parseSource('bolo(1 + 2.5, 3 < 4);');
    const [sum] = childNodes(childNodes(program)[0]);
    expect([...analyze(program).widenings]).toEqual([childNodes(sum)[0].id]);
  });

  it.each(['number("5")', 'number(sahi)', 'decimal("5")'])('reports E314 for %s', (source) => {
    expect(errorsIn(`bolo(${source});`)).toEqual([`E314 ${source}`]);
  });
});
