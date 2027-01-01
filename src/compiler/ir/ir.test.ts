import { describe, expect, it } from 'vitest';
import { buildSource as build } from '../../../tests/support/phases';
import { childNodes } from '../parser/childNodes';
import { formatFunction } from './format';

function formatSource(source: string): string[][] {
  const { ir, semantic } = build(source);
  return ir.functions.map((fn) => formatFunction(fn, semantic.symbols));
}

describe('buildIR', () => {
  it('turns bolo(2 + 3); into three instructions in <main>', () => {
    const { ir } = build('bolo(2 + 3);');
    expect(ir.functions).toHaveLength(1);
    expect(ir.functions[0]).toMatchObject({ symbolId: null, name: '<main>', params: [] });
    expect(formatFunction(ir.functions[0], [])).toEqual(['t1 = 2 + 3', 'print t1', 'return']);
  });

  it('uses a new temp for each operation, innermost first', () => {
    expect(formatSource('bolo(1 + 2 + 3);')).toEqual([
      ['t1 = 1 + 2', 't2 = t1 + 3', 'print t2', 'return'],
    ]);
  });

  it('prints a constant without a temp', () => {
    expect(formatSource('bolo(5);')).toEqual([['print 5', 'return']]);
  });

  it('gives an empty program a single return', () => {
    expect(formatSource('')).toEqual([['return']]);
  });
});

describe('origins', () => {
  it('links every instruction to the tree, with the node to blame first', () => {
    const { program, ir } = build('bolo(2 + 3);');
    const print = childNodes(program)[0];
    const sum = childNodes(print)[0];
    const [two, three] = childNodes(sum);
    const [block] = ir.functions[0].blocks;

    expect(block.instrs.map((instr) => instr.origins)).toEqual([
      [sum.id, two.id, three.id],
      [print.id],
    ]);
    expect(block.terminator.origins).toEqual([program.id]);
  });

  it('gives every instruction a unique id', () => {
    const [block] = build('bolo(1 + 2);\nbolo(3);').ir.functions[0].blocks;
    const ids = [...block.instrs, block.terminator].map((instr) => instr.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('types in the IR', () => {
  it('turns an automatic conversion into a cast', () => {
    expect(formatSource('bolo(1 + 2.5);')).toEqual([
      ['t1 = decimal(1)', 't2 = t1 + 2.5', 'print t2', 'return'],
    ]);
  });

  it('writes each kind of constant the way Jugnu does', () => {
    expect(formatSource('bolo(4.0, "a\\n", sahi, galat);')[0][0]).toBe('print 4.0, "a\\n", sahi, galat');
  });

  it('builds unary operators and casts', () => {
    expect(formatSource('bolo(-5, nahi sahi, text(2));')[0].slice(0, 3)).toEqual([
      't1 = -5',
      't2 = nahi sahi',
      't3 = text(2)',
    ]);
  });
});

describe('variables', () => {
  it('matches the SPEC section 8 example before optimization', () => {
    const source = 'rakho x = 5;\nrakho total: number = 2 * 10 + x;\nbolo(total);';
    expect(formatSource(source)).toEqual([
      ['x = 5', 't1 = 2 * 10', 't2 = t1 + x', 'total = t2', 'print total', 'return'],
    ]);
  });

  it('converts a number before storing it in a decimal variable', () => {
    expect(formatSource('rakho x: decimal = 1;')[0]).toEqual(['t1 = decimal(1)', 'x = t1', 'return']);
  });
});

describe('control flow', () => {
  it('builds agar and warna as two blocks that meet again', () => {
    expect(formatSource('rakho x = 1; agar (x < 2) { bolo(1); } warna { bolo(2); } bolo(3);')[0]).toEqual([
      'B0:', 'x = 1', 't1 = x < 2', 'if t1 jump B1 else B2',
      'B1:', 'print 1', 'jump B3',
      'B2:', 'print 2', 'jump B3',
      'B3:', 'print 3', 'return',
    ]);
  });

  it('skips the block when there is no warna', () => {
    expect(formatSource('agar (sahi) { bolo(1); }')[0]).toEqual([
      'B0:', 'if sahi jump B1 else B2',
      'B1:', 'print 1', 'jump B2',
      'B2:', 'return',
    ]);
  });

  it('sends choro to the update step of phirse, and bas to the end', () => {
    const source = 'phirse (rakho i = 0; i < 3; i = i + 1) { agar (sahi) { choro; } bas; }';
    expect(formatSource(source)[0]).toEqual([
      'B0:', 'i = 0', 'jump B1',
      'B1:', 't1 = i < 3', 'if t1 jump B2 else B6',
      'B2:', 'if sahi jump B3 else B4',
      'B3:', 'jump B5',
      'B4:', 'jump B6',
      'B5:', 't2 = i + 1', 'i = t2', 'jump B1',
      'B6:', 'return',
    ]);
  });

  it('sends choro in jabtak back to the condition', () => {
    expect(formatSource('jabtak (sahi) { choro; }')[0]).toEqual([
      'B0:', 'jump B1',
      'B1:', 'if sahi jump B2 else B3',
      'B2:', 'jump B1',
      'B3:', 'return',
    ]);
  });

  it('runs the right side of aur only if the left is true, and of ya only if it is false', () => {
    expect(formatSource('bolo(sahi aur galat);')[0]).toEqual([
      'B0:', 't1 = sahi', 'if sahi jump B1 else B2',
      'B1:', 't1 = galat', 'jump B2',
      'B2:', 'print t1', 'return',
    ]);
    expect(formatSource('bolo(sahi ya galat);')[0]).toContain('if sahi jump B2 else B1');
  });

  it('leaves out code that can never run', () => {
    expect(formatSource('jabtak (sahi) { bas; bolo(1); }')[0]).not.toContain('print 1');
  });
});

describe('functions', () => {
  it('builds each function on its own, after <main>', () => {
    const source = 'scene double(n: number): number { yelo n * 2; } double(1); bolo(double(2));';
    expect(formatSource(source)).toEqual([
      ['double(1)', 't1 = double(2)', 'print t1', 'return'],
      ['t1 = n * 2', 'return t1'],
    ]);
    const { ir } = build(source);
    expect(ir.functions.map((fn) => [fn.name, fn.params.length])).toEqual([
      ['<main>', 0],
      ['double', 1],
    ]);
  });

  it('keeps instruction ids unique across functions', () => {
    const { ir } = build('scene f() { bolo(1); } f(); bolo(2);');
    const blocks = ir.functions.flatMap((fn) => fn.blocks);
    const ids = blocks.flatMap((block) => [...block.instrs, block.terminator]).map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('ends a function that returns nothing with a plain return', () => {
    expect(formatSource('scene f() { bolo(1); }')[1]).toEqual(['print 1', 'return']);
  });

  it('adds no extra return after agar and warna that both return', () => {
    const source = 'scene f(a: yesno): number { agar (a) { yelo 1; } warna { yelo 2; } }';
    expect(formatSource(source)[1]).toEqual([
      'B0:', 'if a jump B1 else B2', 'B1:', 'return 1', 'B2:', 'return 2',
    ]);
  });
});

describe('arrays', () => {
  it('builds reading, writing and the built-in functions as single instructions', () => {
    const source =
      'rakho a = [1, 2]; rakho b = bharo(3, "x"); a[0] = a[1] + kitne(b); kitne(a); bharo(1, 1);';
    expect(formatSource(source)[0]).toEqual([
      't1 = [1, 2]', 'a = t1',
      't2 = bharo(3, "x")', 'b = t2',
      't3 = a[1]', 't4 = kitne(b)', 't5 = t3 + t4', 'a[0] = t5',
      't6 = kitne(a)',
      't7 = bharo(1, 1)',
      'return',
    ]);
  });

  it('blames the element, not the whole assignment, for a wrong index', () => {
    const { program, ir } = build('rakho a = [1]; a[5] = 2;');
    const store = ir.functions[0].blocks[0].instrs.find((instr) => instr.op === 'store');
    expect(store?.origins[0]).toBe(childNodes(program.items[1])[0].id);
  });
});
