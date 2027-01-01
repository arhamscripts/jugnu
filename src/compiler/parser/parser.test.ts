import { describe, expect, it } from 'vitest';
import { lex } from '../lexer/lexer';
import type { Expr } from '../shared/types';
import { childNodes } from './childNodes';
import { parse } from './parser';

const parseSource = (source: string) => parse(lex(source).tokens);

/** Writes an expression with full parentheses, so tests can see its shape. */
function shape(expr: Expr): string {
  if (expr.kind === 'IntLit') return String(expr.value);
  if (expr.kind === 'Binary') return `(${shape(expr.left)} ${expr.operator} ${shape(expr.right)})`;
  throw new Error(`Unexpected ${expr.kind}`);
}

function printedShapes(source: string): string[] {
  return parseSource(source).program.items.map((item) => {
    if (item.kind !== 'Print') throw new Error(`Unexpected ${item.kind}`);
    return item.args.map(shape).join(', ');
  });
}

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

  it('makes + left-associative', () => {
    expect(printedShapes('bolo(1 + 2 + 3);')).toEqual(['((1 + 2) + 3)']);
  });

  it('accepts the other spelling and several statements', () => {
    expect(printedShapes('bol(1);\nbolo(2);')).toEqual(['1', '2']);
  });

  it('accepts an empty program', () => {
    expect(parseSource('')).toMatchObject({ program: { items: [] }, diagnostics: [] });
  });
});

describe('click-to-trace data', () => {
  it('gives each node a unique id and the source and tokens it came from', () => {
    const source = 'bolo(2 + 3);';
    const { program } = parseSource(source);
    const print = childNodes(program)[0];
    const sum = childNodes(print)[0];
    const nodes = [program, print, sum, ...childNodes(sum)];

    expect(new Set(nodes.map((node) => node.id)).size).toBe(5);
    expect(nodes.map((node) => source.slice(node.span.start, node.span.end))).toEqual([
      'bolo(2 + 3);',
      'bolo(2 + 3);',
      '2 + 3',
      '2',
      '3',
    ]);
    expect(sum).toMatchObject({ firstToken: 2, lastToken: 4 });
  });
});

describe('syntax errors', () => {
  it.each([
    ['a missing semicolon', 'bolo(2 + 3)', ';', '<eof>', 11],
    ['a missing value', 'bolo(2 + );', '<expression>', ')', 9],
    ['a missing bracket', 'bolo 2;', '(', '2', 5],
    ['a statement that does not start with a keyword', '2;', '<statement>', '2', 0],
  ])('reports E201 for %s', (_case, source, expected, found, start) => {
    expect(parseSource(source).diagnostics).toMatchObject([
      { code: 'E201', phase: 'parser', args: { expected, found }, span: { start } },
    ]);
  });

  it('recovers after an error, so one compile reports several', () => {
    const { program, diagnostics } = parseSource('bolo(;\nbolo(1);\nbolo(2 3);\nbolo(4);');
    expect(diagnostics.map((error) => error.span.line)).toEqual([1, 3]);
    expect(program.items).toHaveLength(2);
  });

  it('recovers at the next statement keyword when the semicolon is missing', () => {
    const { program, diagnostics } = parseSource('bolo(1)\nbolo(2);');
    expect(diagnostics).toMatchObject([{ args: { expected: ';', found: 'bolo' } }]);
    expect(program.items).toHaveLength(1);
  });

  it('skips error tokens without renumbering the others', () => {
    const { program, diagnostics } = parseSource('bolo(@ 7);');
    expect(diagnostics).toEqual([]);
    expect(childNodes(childNodes(program)[0])[0]).toMatchObject({ value: 7, firstToken: 3 });
  });
});
