import { describe, expect, it } from 'vitest';
import { buildSource } from '../../../tests/support/phases';
import { formatFunction } from '../ir/format';
import { liveVariables } from '../ir/liveness';
import { cleanUpControlFlow } from './cleanUpControlFlow';
import { foldConstants } from './foldConstants';
import { mergeCopies } from './mergeCopies';
import { optimize } from './optimize';
import { instructionPass, type Pass } from './pass';
import { propagateCopies } from './propagateCopies';
import { removeDeadCode } from './removeDeadCode';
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

describe('copy merging', () => {
  const merged = (source: string) => passText([mergeCopies], source);

  it('writes a result straight into the variable', () => {
    expect(merged('rakho a = 3; rakho v = a + 1; v = v * 2; bolo(v);')).toEqual([
      'a = 3', 'v = a + 1', 'v = v * 2', 'print v', 'return',
    ]);
  });

  it('keeps a temp that is read somewhere else too', () => {
    const { ir, semantic } = buildSource('rakho a = 3; rakho v = a + 1; bolo(a + 1);');
    const { ir: after } = optimize(ir, semantic.symbols, [shareSubexpressions, mergeCopies]);
    expect(formatFunction(after.functions[0], semantic.symbols)).toEqual([
      'a = 3', 't1 = a + 1', 'v = t1', 't2 = t1', 'print t2', 'return',
    ]);
  });

  it('keeps both origins, with the one that can fail first', () => {
    const { ir, semantic } = buildSource('rakho a = 0; rakho v = 1 / a; bolo(v);');
    const [, divide, copy] = ir.functions[0].blocks[0].instrs;
    const after = optimize(ir, semantic.symbols, [mergeCopies]).ir.functions[0].blocks[0].instrs[1];
    expect(after.id).toBe(divide.id);
    expect(after.origins[0]).toBe(divide.origins[0]);
    expect(after.origins).toEqual(expect.arrayContaining(copy.origins));
  });
});

describe('liveness', () => {
  it('follows a loop back to its start', () => {
    const source =
      'rakho i = 0; rakho last = 0; rakho unused = 1; jabtak (i < 3) { last = i; i = i + 1; } bolo(last);';
    const { ir, semantic } = buildSource(source);
    const live = liveVariables(ir.functions[0]).atEnd;
    const names = (block: number) =>
      [...(live.get(block) ?? [])].map((key) => semantic.symbols[Number(key.slice(1))].name).sort();
    // B0 enters the loop, B1 is the condition, B2 the body and B3 comes after.
    expect([0, 1, 2, 3].map(names)).toEqual([['i', 'last'], ['i', 'last'], ['i', 'last'], []]);
  });
});

describe('dead code elimination', () => {
  const cleaned = (source: string) => passText([removeDeadCode], source);

  it('removes a chain of results that lead nowhere', () => {
    expect(cleaned('rakho a = 1; rakho b = a + 1; rakho c = b * 2; bolo("x");')).toEqual([
      'print "x"', 'return',
    ]);
  });

  it('removes a value that is written again before it is read', () => {
    expect(cleaned('rakho a = 1; a = 2; bolo(a);')).toEqual(['a = 2', 'print a', 'return']);
  });

  it('keeps a value that is read only in another block', () => {
    expect(cleaned('rakho a = 1; agar (sahi) { bolo(a); }')).toContain('a = 1');
  });

  it.each([
    ['rakho z = 0; rakho a = 1 / z;', 't1 = 1 / z'],
    ['rakho z = 0; rakho a = 1 % z;', 't1 = 1 % z'],
    ['rakho d = 9.0; rakho a = number(d);', 't1 = number(d)'],
    ['rakho l = [1]; rakho a = l[5];', 't2 = l[5]'],
    ['rakho n = -1; rakho a = bharo(n, 0);', 't2 = bharo(n, 0)'],
    ['scene f(): number { bolo(1); yelo 1; } rakho a = f();', 't1 = f()'],
    ['rakho l = [1]; l[0] = 2;', 'l[0] = 2'],
  ])('keeps what could fail or do something: %s', (source, line) => {
    expect(cleaned(source)).toContain(line);
  });

  it.each([
    'rakho a = 7; rakho b = a / 2;',
    'rakho a = 7.0; rakho b = a / 0.0;',
    'rakho a = 7; rakho b = number(a);',
    'rakho a = 7; rakho b = text(a) + "x";',
    'rakho a = [1, 2]; rakho b = kitne(a);',
    'rakho a = bharo(5, 0);',
  ])('removes what cannot fail: %s', (source) => {
    expect(cleaned(source)).toEqual(['return']);
  });
});

describe('control flow cleanup', () => {
  const cleaned = (source: string) => passText([cleanUpControlFlow], source);

  it('takes the only possible side of a branch and removes the other', () => {
    const source = (condition: string) =>
      `agar (${condition}) { bolo(1); } warna { bolo(2); } bolo(3);`;
    expect(cleaned(source('sahi')).filter((line) => line.startsWith('print'))).toEqual([
      'print 1', 'print 3',
    ]);
    expect(cleaned(source('galat')).filter((line) => line.startsWith('print'))).toEqual([
      'print 2', 'print 3',
    ]);
  });

  it('jumps past blocks that only jump', () => {
    const source = 'rakho a = sahi; agar (a) { } warna { } bolo(1);';
    expect(cleaned(source)).toEqual([
      'B0:', 'a = sahi', 'if a jump B3 else B3', 'B3:', 'print 1', 'return',
    ]);
  });

  it.each([
    'jabtak (sahi) { }',
    'jabtak (sahi) { jabtak (sahi) { } }',
    'jabtak (sahi) { choro; }',
  ])('finishes, and keeps the endless loop: %s', (source) => {
    const { ir, semantic } = buildSource(source);
    const result = optimize(ir, semantic.symbols);
    const { terminator } = result.ir.functions[0].blocks[result.ir.functions[0].blocks.length - 1];
    expect(terminator.op).toBe('jump');
    expect(formatFunction(result.ir.functions[0], semantic.symbols)).not.toContain('return');
  });

  it('removes a loop that never starts', () => {
    const { ir, semantic } = buildSource('jabtak (1 > 2) { bolo(1); } bolo(2);');
    const text = formatFunction(optimize(ir, semantic.symbols).ir.functions[0], semantic.symbols);
    expect(text).not.toContain('print 1');
    expect(text).toContain('print 2');
  });
});

describe('optimize', () => {
  it('turns the worked example in SPEC section 8 into two instructions', () => {
    const { ir, semantic } = buildSource(
      'rakho x = 5;\nrakho total: number = 2 * 10 + x;\nbolo(total);',
    );
    const result = optimize(ir, semantic.symbols);
    expect(formatFunction(result.ir.functions[0], semantic.symbols)).toEqual(['print 25', 'return']);
    expect(result).toMatchObject({ countBefore: 6, countAfter: 2 });
  });

  it('logs one removal for every instruction that is gone', () => {
    const source = 'scene f(n: number): number { rakho a = n * 1; yelo a + 0; } rakho x = 2; bolo(f(x));';
    const { ir, semantic } = buildSource(source);
    const { steps, countBefore, countAfter } = optimize(ir, semantic.symbols);
    expect(steps.filter(({ after }) => after === null)).toHaveLength(countBefore - countAfter);
  });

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
    expect(optimize(irFor('bolo(2 + 3);'), [])).toMatchObject({ countBefore: 3, countAfter: 2 });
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
