import { describe, expect, it } from 'vitest';
import { lex } from '../lexer/lexer';
import type { AstNode, TypeNode } from '../shared/types';
import { allNodes, childNodes } from './childNodes';
import { parse } from './parser';

const parseSource = (source: string) => parse(lex(source).tokens);

const typeText = ({ base, isArray }: TypeNode) => base + (isArray ? '[]' : '');

/** Writes a tree with full parentheses, so tests can see its shape. */
function shape(node: AstNode): string {
  const list = (nodes: AstNode[]) => nodes.map(shape).join(', ');
  switch (node.kind) {
    case 'Program':
      return node.items.map(shape).join(' ');
    case 'FuncDecl': {
      const returnType = node.returnType ? `: ${typeText(node.returnType)}` : '';
      return `scene ${node.name}(${list(node.params)})${returnType} ${shape(node.body)}`;
    }
    case 'Param':
      return `${node.name}: ${typeText(node.type)}`;
    case 'TypeNode':
      return typeText(node);
    case 'VarDecl': {
      const type = node.declaredType ? `: ${typeText(node.declaredType)}` : '';
      return `rakho ${node.name}${type} = ${shape(node.init)};`;
    }
    case 'Assign':
      return `${shape(node.target)} = ${shape(node.value)};`;
    case 'If': {
      const otherwise = node.else ? ` warna ${shape(node.else)}` : '';
      return `agar ${shape(node.cond)} ${shape(node.then)}${otherwise}`;
    }
    case 'While':
      return `jabtak ${shape(node.cond)} ${shape(node.body)}`;
    case 'For':
      return `phirse [${shape(node.init)} ${shape(node.cond)}; ${shape(node.update)}] ${shape(node.body)}`;
    case 'Return':
      return node.value ? `yelo ${shape(node.value)};` : 'yelo;';
    case 'Break':
      return 'bas;';
    case 'Continue':
      return 'choro;';
    case 'Print':
      return `bolo ${list(node.args)};`;
    case 'Block':
      return `{${node.body.map(shape).join(' ')}}`;
    case 'CallStmt':
      return `${shape(node.call)};`;
    case 'IntLit':
    case 'DecimalLit':
      return String(node.value);
    case 'StringLit':
      return JSON.stringify(node.value);
    case 'BoolLit':
      return node.value ? 'sahi' : 'galat';
    case 'Name':
      return node.name;
    case 'Call':
      return `${node.callee}(${list(node.args)})`;
    case 'Cast':
      return `${node.to}(${shape(node.value)})`;
    case 'ArrayLit':
      return `[${list(node.elements)}]`;
    case 'Index':
      return `${shape(node.array)}[${shape(node.index)}]`;
    case 'Unary':
      return `(${node.operator} ${shape(node.operand)})`;
    case 'Binary':
    case 'Logical':
      return `(${shape(node.left)} ${node.operator} ${shape(node.right)})`;
  }
}

function shapeOf(source: string): string {
  const { program, diagnostics } = parseSource(source);
  expect(diagnostics).toEqual([]);
  return shape(program);
}

const errorsIn = (source: string) =>
  parseSource(source).diagnostics.map(({ code, span }) => `${code} ${span.line}`);

describe('syntax tree', () => {
  it('builds the tree for bolo(2 + 3);', () => {
    const { program, diagnostics } = parseSource('bolo(2 + 3);');
    expect(diagnostics).toEqual([]);
    expect(program).toMatchObject({
      kind: 'Program',
      items: [
        {
          kind: 'Print',
          args: [
            {
              kind: 'Binary',
              operator: '+',
              left: { kind: 'IntLit', value: 2 },
              right: { kind: 'IntLit', value: 3 },
            },
          ],
        },
      ],
    });
  });

  it('accepts the other spelling and several statements', () => {
    expect(shapeOf('bol(1);\nbolo(2);')).toBe('bolo 1; bolo 2;');
  });

  it('accepts an empty program', () => {
    expect(parseSource('')).toMatchObject({ program: { items: [] }, diagnostics: [] });
  });
});

describe('expressions', () => {
  it.each([
    ['1 + 2 + 3', '((1 + 2) + 3)'],
    ['10 - 4 - 3', '((10 - 4) - 3)'],
    ['1 + 2 * 3', '(1 + (2 * 3))'],
    ['8 / 4 % 3 * 2', '(((8 / 4) % 3) * 2)'],
    ['(1 + 2) * 3', '((1 + 2) * 3)'],
    ['- - 5 * 2', '((- (- 5)) * 2)'],
    ['a + 1 < b * 2', '((a + 1) < (b * 2))'],
    ['nahi x == y', '(nahi (x == y))'],
    ['nahi nahi a aur b', '((nahi (nahi a)) aur b)'],
    ['a ya b aur c ya d', '((a ya (b aur c)) ya d)'],
    ['-list[0]', '(- list[0])'],
    ['list[i + 1]', 'list[(i + 1)]'],
    ['f()[0]', 'f()[0]'],
    ['f(1, g(x), "a")', 'f(1, g(x), "a")'],
    ['number(2.5) + 1', '(number(2.5) + 1)'],
    ['[1, 2 + 3]', '[1, (2 + 3)]'],
    ['sahi == galat', '(sahi == galat)'],
  ])('%s', (source, expected) => {
    expect(shapeOf(`bolo(${source});`)).toBe(`bolo ${expected};`);
  });

  it('allows a comparison inside parentheses to be compared again', () => {
    expect(shapeOf('bolo((a < b) == c);')).toBe('bolo ((a < b) == c);');
  });
});

describe('statements', () => {
  it.each([
    ['rakho x = 5;', 'rakho x = 5;'],
    ['rakho x: decimal[] = y;', 'rakho x: decimal[] = y;'],
    ['x = 1;', 'x = 1;'],
    ['x[0] = 1;', 'x[0] = 1;'],
    ['f(1);', 'f(1);'],
    ['{ x = 1; { } }', '{x = 1; {}}'],
    ['agar (a) { } warna agar (b) { } warna { bas; }', 'agar a {} warna agar b {} warna {bas;}'],
    ['jabtak (a) { choro; }', 'jabtak a {choro;}'],
    [
      'phirse (rakho i = 0; i < 3; i = i + 1) { }',
      'phirse [rakho i = 0; (i < 3); i = (i + 1);] {}',
    ],
    ['phirse (i = 0; i < 3; a[0] = 1) { }', 'phirse [i = 0; (i < 3); a[0] = 1;] {}'],
    ['scene f() { yelo; }', 'scene f() {yelo;}'],
    [
      'scene f(a: number, b: text[]): yesno { yelo a; }',
      'scene f(a: number, b: text[]): yesno {yelo a;}',
    ],
  ])('%s', (source, expected) => {
    expect(shapeOf(source)).toBe(expected);
  });
});

describe('click-to-trace data', () => {
  it('gives each node a unique id and the source and tokens it came from', () => {
    const source = 'bolo(2 + 3);';
    const { program } = parseSource(source);
    const nodes = allNodes(program);

    expect(new Set(nodes.map((node) => node.id)).size).toBe(5);
    expect(nodes.map((node) => source.slice(node.span.start, node.span.end))).toEqual([
      'bolo(2 + 3);',
      'bolo(2 + 3);',
      '2 + 3',
      '2',
      '3',
    ]);
    expect(nodes[2]).toMatchObject({ firstToken: 2, lastToken: 4 });
  });

  it('includes parentheses in the node around them, as SPEC section 7.2 shows', () => {
    const source = 'bolo((a + b) * c);';
    const [product, sum] = allNodes(parseSource(source).program).filter(
      (node) => node.kind === 'Binary',
    );
    expect(source.slice(product.span.start, product.span.end)).toBe('(a + b) * c');
    expect(source.slice(sum.span.start, sum.span.end)).toBe('a + b');
  });

  it('covers each statement from its first token to its last', () => {
    const source = 'rakho x = 1;x = 2;f();agar (a) { } warna { }scene g() { yelo; }';
    const { program } = parseSource(source);
    expect(program.items.map((item) => source.slice(item.span.start, item.span.end))).toEqual([
      'rakho x = 1;',
      'x = 2;',
      'f();',
      'agar (a) { } warna { }',
      'scene g() { yelo; }',
    ]);
  });
});

describe('syntax errors', () => {
  it.each([
    ['a missing semicolon', 'bolo(2 + 3)', ';', '<eof>', 11],
    ['a missing value', 'bolo(2 + );', '<expression>', ')', 9],
    ['a missing bracket', 'bolo 2;', '(', '2', 5],
    ['a statement that does not start with a keyword', '2;', '<statement>', '2', 0],
    ['a missing name', 'rakho = 5;', '<name>', '=', 6],
    ['a missing type', 'rakho x: = 5;', '<type>', '=', 9],
    ['a keyword used as a name', 'rakho number = 5;', '<name>', 'number', 6],
    ['an empty array', 'bolo([]);', '<expression>', ']', 6],
    ['an unclosed block', 'agar (a) { bas;', '}', '<eof>', 15],
    ['a stray closing brace', '}', '<statement>', '}', 0],
  ])('reports E201 for %s', (_case, source, expected, found, start) => {
    expect(parseSource(source).diagnostics).toMatchObject([
      { code: 'E201', phase: 'parser', args: { expected, found }, span: { start } },
    ]);
  });

  it.each(['f() = 1;', 'f()[0] = 1;', 'x[0][1] = 1;'])('reports E202 for %s', (source) => {
    expect(parseSource(source)).toMatchObject({
      diagnostics: [{ code: 'E202', span: { start: 0 } }],
      program: { items: [] },
    });
  });

  it.each(['x;', 'x + 1;', 'x[0];'])('reports E203 for %s', (source) => {
    expect(errorsIn(`${source}\nbolo(1);`)).toEqual(['E203 1']);
  });

  it('reports E204 at the second comparison', () => {
    expect(parseSource('bolo(a < b < c);').diagnostics).toMatchObject([
      { code: 'E204', span: { start: 11 } },
    ]);
  });

  it('reports E205 for a function inside a block, and still checks the function', () => {
    expect(errorsIn('{ scene f() {\nbolo(;\n}\n}\nbolo(1);')).toEqual(['E205 1', 'E201 2']);
  });
});

describe('suggestions', () => {
  it.each([
    ['rakhoo x = 5;', 'E203', 'rakho'],
    ['while (x) { }', 'E201', 'jabtak'],
    ['if (x) { }', 'E201', 'agar'],
  ])('%s', (source, code, suggestion) => {
    expect(parseSource(source).diagnostics).toMatchObject([{ code, suggestion }]);
  });
});

describe('recovery', () => {
  it('reports several errors in one compile', () => {
    const { program, diagnostics } = parseSource('bolo(;\nbolo(1);\nbolo(2 3);\nbolo(4);');
    expect(diagnostics.map((error) => error.span.line)).toEqual([1, 3]);
    expect(program.items).toHaveLength(2);
  });

  it('continues at the next statement keyword when the semicolon is missing', () => {
    const { program, diagnostics } = parseSource('bolo(1)\nbolo(2);');
    expect(diagnostics).toMatchObject([{ args: { expected: ';', found: 'bolo' } }]);
    expect(program.items).toHaveLength(1);
  });

  it('keeps the good statements of a block', () => {
    const { program, diagnostics } = parseSource('{ bolo(1); bolo(; bolo(2); }');
    expect(diagnostics).toHaveLength(1);
    expect(shape(program)).toBe('{bolo 1; bolo 2;}');
  });

  it.each([
    ['agar', 'agar (a b) {\nbolo(;\n} warna {\nbolo(;\n}\nbolo(1);', ['E201 1', 'E201 2', 'E201 4']],
    ['jabtak', 'jabtak a) {\nbolo(;\n}\nbolo(1);', ['E201 1', 'E201 2']],
    ['phirse', 'phirse (rakho i 0; i < 3; i = i + 1) {\nbolo(;\n}\nbolo(1);', ['E201 1', 'E201 2']],
    ['scene', 'scene f(a) {\nbolo(;\n}\nbolo(1);', ['E201 1', 'E201 2']],
    ['an unknown keyword', 'if (a) {\nbolo(;\n}\nbolo(1);', ['E201 1', 'E201 2']],
  ])('checks the block after a broken %s header once', (_case, source, expected) => {
    expect(errorsIn(source)).toEqual(expected);
  });

  it('always finishes, whatever the tokens are', () => {
    const pieces = ['{', '}', '(', ')', ';', 'agar', 'warna', 'scene', 'phirse', 'x', '=', '5', ','];
    for (const a of pieces) {
      for (const b of pieces) {
        for (const c of pieces) parseSource(`${a} ${b} ${c}`);
      }
    }
  });
});

describe('error tokens', () => {
  it('skips them without renumbering the others', () => {
    const { program, diagnostics } = parseSource('bolo(@ 7);');
    expect(diagnostics).toEqual([]);
    expect(childNodes(childNodes(program)[0])[0]).toMatchObject({ value: 7, firstToken: 3 });
  });

  it.each(['bolo(99999999999);', 'bolo(2 @ 3);', '12abc;', 'bolo("abc);', 'agar (x @ 3) { bas; }'])(
    'adds no syntax error for the statement %s',
    (source) => {
      expect(lex(source).diagnostics).toHaveLength(1);
      expect(parseSource(`${source}\nbolo(1);`).diagnostics).toEqual([]);
    },
  );

  it('still reports a syntax error in another statement, or before the bad token', () => {
    expect(errorsIn('bolo(@ 1);\nbolo(;')).toEqual(['E201 2']);
    expect(errorsIn('bolo(1 2 @);')).toEqual(['E201 1']);
  });
});

describe('nesting limit', () => {
  const height = (node: AstNode): number => 1 + Math.max(0, ...childNodes(node).map(height));
  const repeat = (text: string, count: number) => text.repeat(count);

  // Each shape puts a program around `n` levels. They cover every way a tree can grow.
  const shapes: [string, (n: number) => string][] = [
    ['- - 1', (n) => `bolo(${repeat('- ', n)}1);`],
    ['nahi nahi sahi', (n) => `bolo(${repeat('nahi ', n)}sahi);`],
    ['1 + 1 + 1', (n) => `bolo(1${repeat(' + 1', n)});`],
    ['2 * 2 * 2', (n) => `bolo(2${repeat(' * 2', n)});`],
    ['sahi aur sahi', (n) => `bolo(sahi${repeat(' aur sahi', n)});`],
    ['sahi ya sahi', (n) => `bolo(sahi${repeat(' ya sahi', n)});`],
    ['a[0][0]', (n) => `bolo(a${repeat('[0]', n)});`],
    ['a[a[0]]', (n) => `bolo(${repeat('a[', n)}0${repeat(']', n)});`],
    ['f(f(1))', (n) => `bolo(${repeat('f(', n)}1${repeat(')', n)});`],
    ['text(text(1))', (n) => `bolo(${repeat('text(', n)}1${repeat(')', n)});`],
    ['[[1]]', (n) => `bolo(${repeat('[', n)}1${repeat(']', n)});`],
    ['{ { } }', (n) => `${repeat('{', n)}${repeat('}', n)}`],
    ['blocks around a type', (n) => `${repeat('{', n)}rakho a: text = b;${repeat('}', n)}`],
    ['agar ... warna agar', (n) => `agar (a) { }${repeat(' warna agar (a) { }', n)}`],
    ['agar inside agar', (n) => `${repeat('agar (a) {', n)}${repeat('}', n)}`],
    ['jabtak inside jabtak', (n) => `${repeat('jabtak (a) {', n)}${repeat('}', n)}`],
    [
      'phirse inside phirse',
      (n) => `${repeat('phirse (i = 0; a; i = i + 1) {', n)}${repeat('}', n)}`,
    ],
    ['function body', (n) => `scene f(a: number) ${repeat('{', n)}${repeat('}', n)}`],
  ];

  it.each(shapes)('allows a tree of 200 levels and no more: %s', (_name, program) => {
    let n = 1;
    while (n < 250 && parseSource(program(n + 1)).diagnostics.length === 0) n++;
    const highest = height(parseSource(program(n)).program);
    // Some shapes grow by two levels at a time, so they can only reach 199.
    const growth = highest - height(parseSource(program(n - 1)).program);
    expect(highest).toBeLessThanOrEqual(200);
    expect(highest + growth).toBeGreaterThan(200);
    expect(parseSource(program(n + 1)).diagnostics).toMatchObject([{ code: 'E206' }]);
  });

  const brackets = (n: number) => `bolo(${repeat('(', n)}1${repeat(')', n)});`;

  it('counts each pair of parentheses as a level, although it adds no node', () => {
    // Program, Print and the 1 use three levels.
    expect(parseSource(brackets(197)).diagnostics).toEqual([]);
    expect(parseSource(brackets(198)).diagnostics).toMatchObject([
      { code: 'E206', args: { limit: '200' }, span: { start: 'bolo('.length + 198 } },
    ]);
  });

  it('adds up parentheses, and a chain built around them', () => {
    const source = (pairs: number, additions: number) =>
      `bolo(${repeat('(', pairs)}1${repeat(')', pairs)}${repeat(' + 1', additions)});`;
    expect(parseSource(source(100, 97)).diagnostics).toEqual([]);
    expect(parseSource(source(100, 98)).diagnostics).toMatchObject([{ code: 'E206' }]);
  });

  it('points a chain at the operator that passed the limit', () => {
    const source = `bolo(1${repeat('+1', 250)});`;
    expect(parseSource(source).diagnostics).toMatchObject([
      { code: 'E206', span: { start: 'bolo(1'.length + 197 * 2 } },
    ]);
  });

  it('counts levels and not length, so many terms side by side are fine', () => {
    const lists = repeat('bolo(1 + 2, (3), [4]);\n', 2000);
    expect(parseSource(lists).diagnostics).toEqual([]);
  });

  it.each([
    ['20,000 open brackets', `bolo(${repeat('(', 20_000)}`],
    ['20,000 nested brackets', brackets(20_000)],
    ['a 20,000-term sum', `bolo(1${repeat(' + 1', 19_999)});`],
    ['20,000 open blocks', repeat('{', 20_000)],
    ['20,000 broken headers', repeat('agar {', 20_000)],
  ])('reports %s once', (_name, source) => {
    expect(parseSource(source).diagnostics.filter(({ code }) => code === 'E206')).toHaveLength(1);
  });

  it('keeps earlier errors and statements, and reports nothing after it', () => {
    const source = `bolo(;\nbolo(7);\n${brackets(500)}\nbolo(;`;
    expect(errorsIn(source)).toEqual(['E201 1', 'E206 3']);
    expect(shape(parseSource(source).program)).toBe('bolo 7;');
  });
});
