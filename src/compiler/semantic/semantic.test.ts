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

  it('starts with one global scope that holds only the built-in functions', () => {
    const { scopes, symbols, bindings } = analyze(parseSource('bolo(1);'));
    expect(scopes).toEqual([{ id: 0, parentId: null, kind: 'global', symbolIds: [0, 1] }]);
    expect(symbols.map(({ name, kind }) => `${kind} ${name}`)).toEqual([
      'builtin kitne',
      'builtin bharo',
    ]);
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

/** The variables a program declares, as `name: type scope`. */
function variablesIn(source: string): string[] {
  return analyze(parseSource(source))
    .symbols.filter((symbol) => symbol.kind === 'variable')
    .map(({ name, type, scopeId }) => `${name}: ${formatType(type)} ${scopeId}`);
}

describe('variables', () => {
  it('builds the symbol table of the SPEC section 8 example', () => {
    const source = 'rakho x = 5;\nrakho total: number = 2 * 10 + x;\nbolo(total);';
    expect(errorsIn(source)).toEqual([]);
    expect(variablesIn(source)).toEqual(['x: number 0', 'total: number 0']);
  });

  it('records where a variable is declared and every place it is mentioned', () => {
    const source = 'rakho x = 1; x = x + 2; bolo(x);';
    const symbol = analyze(parseSource(source)).symbols[2];
    expect(symbol.declaredAt?.start).toBe(6);
    expect(symbol.references.map((span) => span.start)).toEqual([13, 17, 29]);
  });

  it('widens a number stored in a decimal variable, when declared and when assigned', () => {
    const source = 'rakho x: decimal = 1; x = 2; bolo(x);';
    expect(errorsIn(source)).toEqual([]);
    expect(analyze(parseSource(source)).widenings.size).toBe(2);
  });

  it.each([
    ['rakho x: number = 1.5;', ['E303 1.5']],
    ['rakho x = 1; x = "a";', ['E303 "a"']],
    ['rakho x: text = 1;', ['E303 1']],
    ['bolo(y);', ['E301 y']],
    ['y = 1;', ['E301 y']],
    ['rakho x = x;', ['E301 x']],
    ['bolo(x); rakho x = 1;', ['E301 x']],
    ['rakho x = 1; rakho x = 2;', ['E302 x']],
    ['rakho kitne = 1;', ['E302 kitne']],
    ['bolo(kitne);', ['E315 kitne']],
    ['bharo = 1;', ['E315 bharo']],
  ])('%s', (source, expected) => {
    expect(errorsIn(source)).toEqual(expected);
  });

  it('points E302 at the second declaration', () => {
    const [error] = analyze(parseSource('rakho x = 1;\nrakho x = 2;')).diagnostics;
    expect(error.span).toMatchObject({ line: 2, column: 7 });
  });

  it('reports nothing more about a variable whose value was already wrong', () => {
    expect(errorsIn('rakho x = missing;\nbolo(x + 1);\nx = "a";')).toEqual(['E301 missing']);
  });
});

describe('scopes', () => {
  it('lets a block hide an outer variable, and forgets its names afterwards', () => {
    expect(errorsIn('rakho x = 1; { rakho x = "a"; bolo(x + "b"); } bolo(x + 1);')).toEqual([]);
    expect(errorsIn('{ rakho y = 1; bolo(y); } bolo(y);')).toEqual(['E301 y']);
  });
});

describe('suggestions', () => {
  it('suggests a visible variable for a misspelled one', () => {
    const { diagnostics } = analyze(parseSource('rakho count = 1;\nbolo(cuont);'));
    expect(diagnostics).toMatchObject([{ code: 'E301', suggestion: 'count' }]);
  });

  it('does not suggest a variable that is out of scope', () => {
    const { diagnostics } = analyze(parseSource('{ rakho count = 1; bolo(count); } bolo(cuont);'));
    expect(diagnostics[0].suggestion).toBeUndefined();
  });
});

describe('unused variables', () => {
  it('warns about a variable that is never read, even if it is assigned', () => {
    const { diagnostics } = analyze(parseSource('rakho x = 1; x = 2;'));
    expect(diagnostics).toMatchObject([{ code: 'W401', severity: 'warning', args: { name: 'x' } }]);
  });

  it('stays quiet while there are errors, because a typo makes the real name look unused', () => {
    expect(errorsIn('rakho count = 1; bolo(cuont);')).toEqual(['E301 cuont']);
  });
});

describe('conditions and loops', () => {
  it.each([
    ['agar (1) { }', ['E305 1']],
    ['jabtak ("a") { }', ['E305 "a"']],
    ['phirse (rakho i = 0; i; i = i + 1) { }', ['E305 i']],
    ['bas;', ['E310 bas;']],
    ['agar (sahi) { choro; }', ['E310 choro;']],
    ['jabtak (sahi) { agar (sahi) { bas; } choro; }', []],
    ['phirse (rakho i = 0; i < 3; i = i + 1) { } bolo(i);', ['E301 i']],
    ['phirse (rakho i = 0; i < 3; i = i + 1) { rakho i = "a"; bolo(i); }', []],
  ])('%s', (source, expected) => {
    expect(errorsIn(source)).toEqual(expected);
  });

  it('gives the header of a phirse loop its own scope', () => {
    const { scopes } = analyze(parseSource('phirse (rakho i = 0; i < 3; i = i + 1) { }'));
    expect(scopes.map(({ kind, parentId }) => [kind, parentId])).toEqual([
      ['global', null],
      ['loop', 0],
      ['block', 1],
    ]);
  });
});

describe('unreachable code', () => {
  it.each([
    ['jabtak (sahi) { bas; bolo(1); bolo(2); }', ['W402 bolo(1);']],
    ['jabtak (sahi) { { choro; } bolo(1); }', ['W402 bolo(1);']],
    ['jabtak (sahi) { agar (sahi) { bas; } warna { choro; } bolo(1); }', ['W402 bolo(1);']],
    ['jabtak (sahi) { agar (sahi) { bas; } bolo(1); }', []],
    ['jabtak (sahi) { bas; }', []],
  ])('%s', (source, expected) => {
    expect(errorsIn(source)).toEqual(expected);
  });
});

describe('functions', () => {
  it.each([
    // Calls
    ['bolo(f(1)); scene f(n: number): number { yelo n; }', []],
    ['scene f(a: decimal) { bolo(a); } f(1);', []],
    ['scene f(a: number) { bolo(a); } f(1.5);', ['E303 1.5']],
    ['scene f(a: number) { bolo(a); } f();', ['E306 f()']],
    ['scene f() { } f(1, 2);', ['E306 f(1, 2)']],
    ['rakho x = 1; x();', ['E307 x']],
    ['scene f() { x(); } rakho x = 1;', ['E307 x']],
    ['f();', ['E301 f']],
    ['scene f() { } bolo(f());', ['E312 f()']],
    ['scene f() { } rakho x = f();', ['E312 f()']],
    ['scene f() { } bolo(f);', ['E315 f']],
    ['scene f() { } f = 1;', ['E315 f']],
    // Returns
    ['scene f(): number { }', ['E308 f']],
    ['scene f(a: yesno): number { agar (a) { yelo 1; } }', ['E308 f']],
    ['scene f(a: yesno): number { agar (a) { yelo 1; } warna { yelo 2; } }', []],
    ['scene f(): number { jabtak (sahi) { yelo 1; } }', ['E308 f']],
    ['scene f(): number { { yelo 1; } }', []],
    ['scene f(): number { yelo; }', ['E303 yelo;']],
    ['scene f(): number { yelo "a"; }', ['E303 "a"']],
    ['scene f() { yelo 1; }', ['E303 1']],
    ['scene f() { yelo; bolo(1); }', ['W402 bolo(1);']],
    ['yelo 1;', ['E309 yelo 1;']],
    ['jabtak (sahi) { f(); } scene f() { bas; }', ['E310 bas;']],
    // Names
    ['scene f(a: number, a: text) { }', ['E302 a']],
    ['scene f(a: number) { rakho a = 1; }', ['E302 a']],
    ['scene f() { } scene f() { }', ['E302 f']],
    ['scene f() { } rakho f = 1;', ['E302 f']],
    ['rakho f = 1; scene f() { }', ['E302 f']],
    ['scene kitne() { }', ['E302 kitne']],
    // Top-level variables
    ['rakho x = 1; scene f() { bolo(x); }', ['E311 x']],
    ['scene f() { x = 1; } rakho x = 1;', ['E311 x']],
    ['rakho x = 1; scene f(x: number) { bolo(x); } f(x);', []],
  ])('%s', (source, expected) => {
    expect(errorsIn(source)).toEqual(expected);
  });

  it('points E302 at whichever declaration comes second', () => {
    const second = (source: string) => analyze(parseSource(source)).diagnostics[0].span.line;
    expect(second('rakho f = 1;\nscene f() { }')).toBe(2);
    expect(second('scene f() { }\nrakho f = 1;')).toBe(2);
  });

  it('stores the types of the parameters and the result', () => {
    const { symbols } = analyze(parseSource('scene f(a: number, b: text[]): yesno { yelo sahi; }'));
    const fn = symbols.find((symbol) => symbol.name === 'f');
    expect(fn?.paramTypes?.map(formatType)).toEqual(['number', 'text[]']);
    expect(fn && formatType(fn.type)).toBe('yesno');
  });

  it('does not suggest a top-level variable inside a function', () => {
    const { diagnostics } = analyze(parseSource('rakho count = 1; scene f() { bolo(cuont); }'));
    expect(diagnostics).toMatchObject([{ code: 'E301' }]);
    expect(diagnostics[0].suggestion).toBeUndefined();
  });
});

describe('arrays', () => {
  it.each([
    ['[1, 2]', 'number[]'],
    ['["a"]', 'text[]'],
    ['bharo(3, 1.5)', 'decimal[]'],
  ])('%s is %s', (source, type) => {
    const program = `rakho x = ${source}; bolo(kitne(x));`;
    expect(errorsIn(program)).toEqual([]);
    expect(variablesIn(program)).toEqual([`x: ${type} 0`]);
  });

  it.each([
    ['rakho a = [1]; a[0] = 2;', []],
    ['rakho a: decimal[] = [1.0]; a[0] = 2; bolo(a[0] + 1);', []],
    ['scene f(a: number[]) { a[0] = 1; } f([2]);', []],
    ['bolo(kitne([1, 2.5]));', ['E313 2.5']],
    ['bolo(kitne(["a", 1, sahi]));', ['E313 1']],
    ['rakho a: decimal[] = [1, 2]; bolo(a[0]);', ['E303 [1, 2]']],
    ['rakho x = 5; bolo(x[0]);', ['E304 x[0]']],
    ['rakho x = 5; x[0] = 1;', ['E304 x[0]']],
    ['rakho a = [1]; bolo(a[1.5]);', ['E304 a[1.5]']],
    ['rakho a = [1]; a["x"] = 1;', ['E304 a["x"]']],
    ['rakho a = [1]; a[0] = "x";', ['E303 "x"']],
    ['rakho a = [1]; bolo(a == a);', ['E304 a == a']],
    ['rakho a = [1]; bolo(a);', ['E303 a']],
    ['rakho a = [1]; bolo(text(a));', ['E314 text(a)']],
    ['rakho a = [[1], [2]]; bolo(a[0]);', ['E303 [1]', 'E303 [2]']],
    ['bolo(kitne(5));', ['E303 5']],
    ['bolo(kitne());', ['E306 kitne()']],
    ['bolo(kitne(bharo(1.5, 1)));', ['E303 1.5']],
    ['bolo(kitne(bharo(1, [2])));', ['E303 [2]']],
    ['bolo(kitne(bharo(1)));', ['E306 bharo(1)']],
    ['bolo(kitne([missing, 1]));', ['E301 missing']],
  ])('%s', (source, expected) => {
    expect(errorsIn(source)).toEqual(expected);
  });
});

it('warns about unused variables and unreachable code together, but not next to errors', () => {
  const unreachable = 'scene f() { yelo; bolo(1); } rakho x = 1;';
  expect(errorsIn(unreachable).sort()).toEqual(['W401 x', 'W402 bolo(1);']);
  expect(errorsIn('rakho x = 1; bolo(y);')).toEqual(['E301 y']);
});
