import { describe, expect, it } from 'vitest';
import { buildSource } from '../../../tests/support/phases';
import { formatFunction } from '../ir/format';
import { foldConstants } from './foldConstants';
import { optimize } from './optimize';
import { instructionPass, type Pass } from './pass';
import { propagateCopies } from './propagateCopies';
import { shareSubexpressions } from './shareSubexpressions';
import { simplifyAlgebra } from './simplifyAlgebra';

const irFor = (source: string) => buildSource(source).ir;

/** The lines of <main> after running only the given passes. */
function passText(passes: Pass[], source: string): string[] {
  const { ir, semantic } = buildSource(source);
  return formatFunction(optimize(ir, semantic.symbols, passes).ir.functions[0], semantic.symbols);
}

/** Folding needs the values of earlier temps, so this puts them in place. */
const foldEverything: Pass[] = [foldConstants, propagateCopies];

describe('constant folding', () => {
  it('replaces 2 + 3 with 5 and logs the change', () => {
    const ir = irFor('bolo(2 + 3);');
    const original = ir.functions[0].blocks[0].instrs[0];
    const result = optimize(ir, [], [foldConstants]);

    expect(formatFunction(result.ir.functions[0], [])).toEqual(['t1 = 5', 'print t1', 'return']);
    expect(result.steps).toEqual([
      {
        round: 1,
        pass: 'constant-folding',
        functionName: '<main>',
        before: 't1 = 2 + 3',
        after: 't1 = 5',
        instrIds: [original.id],
        origins: original.origins,
      },
    ]);
  });

  it('carries the id and origins forward, because click-to-trace needs them', () => {
    const ir = irFor('bolo(2 + 3);');
    const before = ir.functions[0].blocks[0].instrs[0];
    const after = optimize(ir, [], [foldConstants]).ir.functions[0].blocks[0].instrs[0];
    expect(after).toMatchObject({ op: 'copy', id: before.id, origins: before.origins });
  });

  it('wraps at 32 bits like the running program', () => {
    expect(passText([foldConstants], 'bolo(2147483647 + 1);')[0]).toBe('t1 = -2147483648');
  });

  it.each([
    ['2147483647 * 2', '-2'],
    ['-7 / 2', '-3'],
    ['-7 % 2', '-1'],
    ['1 - 2', '-1'],
    ['1.5 + 2.5', '4.0'],
    ['1.0 / 0.0', 'Infinity'],
    ['0.0 / 0.0 == 0.0 / 0.0', 'galat'],
    ['"a" + "b"', '"ab"'],
    ['"a" == "a"', 'sahi'],
    ['sahi != galat', 'sahi'],
    ['3 >= 4', 'galat'],
    ['nahi sahi', 'galat'],
    ['number(-2.9)', '-2'],
    ['decimal(3)', '3.0'],
    ['text(4.0)', '"4.0"'],
  ])('folds %s to %s', (source, value) => {
    const lines = passText(foldEverything, `bolo(${source});`);
    expect(lines.at(-2)).toBe(`print ${value}`);
  });

  it.each([
    ['bolo(1 / 0);', 't1 = 1 / 0'],
    ['bolo(1 % 0);', 't1 = 1 % 0'],
    ['bolo(number(3000000000.0));', 't1 = number(3000000000.0)'],
  ])('leaves %s to the running program, which must report it', (source, line) => {
    expect(passText([foldConstants], source)[0]).toBe(line);
  });

  it('joins text up to 1,000 characters and no further', () => {
    const join = (length: number) => `bolo("${'a'.repeat(length)}" + "b");`;
    expect(optimize(irFor(join(999)), [], [foldConstants]).steps).toHaveLength(1);
    expect(optimize(irFor(join(1000)), [], [foldConstants]).steps).toHaveLength(0);
  });

  it('leaves an operation alone when one side is not a constant', () => {
    expect(passText([foldConstants], 'bolo(1 + 2 + 3);')).toEqual([
      't1 = 3',
      't2 = t1 + 3',
      'print t2',
      'return',
    ]);
  });
});

describe('algebraic simplification', () => {
  const simplified = (type: string, expression: string) =>
    passText([simplifyAlgebra], `rakho x = ${type}; bolo(${expression});`)[1];

  it.each([
    ['x + 0', 't1 = x'],
    ['0 + x', 't1 = x'],
    ['x * 1', 't1 = x'],
    ['1 * x', 't1 = x'],
    ['x * 0', 't1 = 0'],
    ['0 * x', 't1 = 0'],
    ['x + 1', 't1 = x + 1'],
  ])('number: %s becomes %s', (expression, expected) => {
    expect(simplified('5', expression)).toBe(expected);
  });

  it.each([
    ['x * 1.0', 't1 = x'],
    ['1.0 * x', 't1 = x'],
    ['x / 1.0', 't1 = x'],
    ['1.0 / x', 't1 = 1.0 / x'],
    ['x + 0.0', 't1 = x + 0.0'], // wrong for -0
    ['x * 0.0', 't1 = x * 0.0'], // wrong for NaN and Infinity
  ])('decimal: %s becomes %s', (expression, expected) => {
    expect(simplified('5.0', expression)).toBe(expected);
  });
});

describe('copy propagation', () => {
  const propagated = (source: string) => passText([propagateCopies], source);

  it('uses constants and other variables directly, also in a return or branch', () => {
    expect(propagated('rakho x = 5; rakho y = x; bolo(y + x);')).toEqual([
      'x = 5', 'y = 5', 't1 = 5 + 5', 'print t1', 'return',
    ]);
    expect(propagated('rakho x = sahi; agar (x) { bolo(1); }')[2]).toBe('if sahi jump B1 else B2');
  });

  it('stops when either side of the copy is written again', () => {
    const source = 'rakho x = 1 / 1; rakho y = x; x = 2 / 1; bolo(y); y = 3 / 1; bolo(y);';
    expect(propagated(source)).toEqual([
      't1 = 1 / 1', 'x = t1', 'y = t1',
      't2 = 2 / 1', 'x = t2', 'print t1',
      't3 = 3 / 1', 'y = t3', 'print t3', 'return',
    ]);
    expect(propagated('rakho a = [1]; rakho x = a[0]; rakho y = x; x = 7; bolo(y);').at(-2)).toBe(
      'print t2',
    );
  });

  it('keeps the old value when a variable swaps with itself', () => {
    const source = 'rakho x = 1; rakho y = 2; rakho temp = x; x = y; y = temp; bolo(x, y);';
    expect(propagated(source).at(-2)).toBe('print 2, 1');
  });

  it('forgets everything at the end of a block', () => {
    const source = 'rakho x = 1; jabtak (x < 3) { x = x + 1; } bolo(x);';
    expect(propagated(source)).toContain('t1 = x < 3');
    expect(propagated(source)).toContain('print x');
  });

  it('tells apart two variables with the same name', () => {
    expect(propagated('rakho x = 1; { rakho x = 2; bolo(x); } bolo(x);')).toEqual([
      'x = 1', 'x = 2', 'print 2', 'print 1', 'return',
    ]);
  });
});

describe('common subexpressions', () => {
  /** The instructions that were replaced by a copy, such as `t2 = a * b → t2 = t1`. */
  function shared(source: string): string[] {
    const { ir, semantic } = buildSource(source);
    return optimize(ir, semantic.symbols, [shareSubexpressions]).steps.map(
      ({ before, after }) => `${before} → ${after}`,
    );
  }

  it.each([
    ['rakho a = 3; bolo(a * a, a * a);', ['t2 = a * a → t2 = t1']],
    ['rakho a = 3; bolo(text(a), text(a));', ['t2 = text(a) → t2 = t1']],
    ['rakho a = [3]; bolo(a[0], a[0]);', ['t3 = a[0] → t3 = t2']],
    ['rakho a = [3]; rakho b = [4]; b[0] = kitne(a); bolo(kitne(a));', ['t4 = kitne(a) → t4 = t3']],
    ['rakho a = 3; bolo(a - 1, 1 - a);', []],
    ['rakho a = 3; bolo(a / 2, decimal(a) / 2.0);', []],
  ])('%s', (source, expected) => {
    expect(shared(source)).toEqual(expected);
  });

  it('computes again after a variable in the expression has changed', () => {
    expect(shared('rakho a = 3; bolo(a * 2); a = 4; bolo(a * 2);')).toEqual([]);
    expect(shared('rakho a = 3; a = a + 1; a = a + 1; bolo(a);')).toEqual([]);
  });

  it('reads an array again after a write, which may be to the same array', () => {
    expect(shared('rakho a = [1]; rakho b = a; bolo(a[0]); b[0] = 2; bolo(a[0]);')).toEqual([]);
    expect(
      shared('scene f(a: number[]) { a[0] = 2; } rakho a = [1]; bolo(a[0]); f(a); bolo(a[0]);'),
    ).toEqual([]);
  });

  it('never shares arrays or calls', () => {
    expect(shared('rakho a = [1, 2]; rakho b = [1, 2]; a[0] = 5; bolo(b[0]);')).toEqual([]);
    expect(shared('rakho a = bharo(1, 2); rakho b = bharo(1, 2); a[0] = 5; bolo(b[0]);')).toEqual([]);
    expect(shared('scene f(): number { bolo(1); yelo 1; } bolo(f(), f());')).toEqual([]);
  });

  it('does not share across blocks', () => {
    expect(shared('rakho a = 3; agar (a > 1) { bolo(a * a); } bolo(a * a);')).toEqual([]);
  });
});

describe('optimize', () => {
  it('does not change its input, so the panel can show before and after', () => {
    const ir = irFor('bolo(2 + 3);');
    const copy = structuredClone(ir);
    optimize(ir, []);
    expect(ir).toEqual(copy);
  });

  it('logs nothing when there is nothing to improve', () => {
    expect(optimize(irFor('bolo(5);'), []).steps).toEqual([]);
  });

  it('counts terminators as instructions', () => {
    expect(optimize(irFor('bolo(2 + 3);'), [])).toMatchObject({ countBefore: 3, countAfter: 3 });
  });

  it('repeats its passes until a round changes nothing', () => {
    // Each round lowers one constant by 1, like a pass that keeps making work for itself.
    const countDown = (stopAt: number) =>
      instructionPass('count-down', (instr) => {
        if (instr.op !== 'print' || instr.args[0].kind !== 'const') return instr;
        const value = Number(instr.args[0].value);
        if (value <= stopAt) return instr;
        return { ...instr, args: [{ kind: 'const', type: 'number', value: value - 1 }] };
      });
    const rounds = (stopAt: number) =>
      optimize(irFor('bolo(50);'), [], [countDown(stopAt)]).steps.map(({ round }) => round);
    expect(rounds(47)).toEqual([1, 2, 3]);
    expect(rounds(0)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]); // the limit
  });
});
