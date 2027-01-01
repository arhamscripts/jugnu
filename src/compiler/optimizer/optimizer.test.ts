import { describe, expect, it } from 'vitest';
import { buildSource } from '../../../tests/support/phases';
import { formatFunction } from '../ir/format';
import { optimize } from './optimize';
import { instructionPass } from './pass';

const irFor = (source: string) => buildSource(source).ir;
const optimizedText = (source: string) =>
  formatFunction(optimize(irFor(source), []).ir.functions[0], []);

describe('constant folding', () => {
  it('replaces 2 + 3 with 5 and logs the change', () => {
    const ir = irFor('bolo(2 + 3);');
    const original = ir.functions[0].blocks[0].instrs[0];
    const result = optimize(ir, []);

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
    const after = optimize(ir, []).ir.functions[0].blocks[0].instrs[0];
    expect(after).toMatchObject({ op: 'copy', id: before.id, origins: before.origins });
  });

  it('wraps at 32 bits like the running program', () => {
    expect(optimizedText('bolo(2147483647 + 1);')[0]).toBe('t1 = -2147483648');
  });

  it('does not touch decimals or text, which add differently', () => {
    expect(optimize(irFor('bolo(1.5 + 2.5, "a" + "b");'), []).steps).toEqual([]);
  });

  it('leaves an addition alone when one side is not a constant', () => {
    expect(optimizedText('bolo(1 + 2 + 3);')).toEqual([
      't1 = 3',
      't2 = t1 + 3',
      'print t2',
      'return',
    ]);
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
