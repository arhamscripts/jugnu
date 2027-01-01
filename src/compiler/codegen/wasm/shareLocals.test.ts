import { expect, it } from 'vitest';
import type { Instr, IRFunction, Operand, Terminator } from '../../shared/types';
import { shareLocals } from './shareLocals';

const number = { kind: 'base', name: 'number' } as const;
const temp = (id: number) => ({ kind: 'temp', id, type: number }) as const;
const one: Operand = { kind: 'const', type: 'number', value: 1 };
const trace = { id: 0, origins: [0] };
const compute = (id: number): Instr => ({
  ...trace, op: 'binary', operator: '+', dest: temp(id), left: one, right: one,
});
const print = (id: number): Instr => ({ ...trace, op: 'print', args: [temp(id)] });
const jump = (target: number): Terminator => ({ ...trace, op: 'jump', target });

const localsOf = (blocks: [Instr[], Terminator][]) => {
  const fn: IRFunction = {
    name: '<main>', symbolId: null, params: [],
    blocks: blocks.map(([instrs, terminator], id) => ({ id, instrs, terminator })),
  };
  const { localOf } = shareLocals(fn);
  return (id: number) => localOf.get(`t${id}`);
};
const stop: Terminator = { ...trace, op: 'return' };

it('lets temps share a local once the first is no longer needed', () => {
  const local = localsOf([[[compute(1), print(1), compute(2), print(2)], stop]]);
  expect(local(1)).toBe(local(2));
});

it('keeps temps apart while both are needed', () => {
  const local = localsOf([[[compute(1), compute(2), print(1), print(2)], stop]]);
  expect(local(1)).not.toBe(local(2));
});

// Jugnu's own IR has no such temp today, but a new optimizer pass could make one.
it('keeps a temp safe over a backward jump, in both blocks', () => {
  const local = localsOf([
    [[], jump(2)],
    [[compute(3), print(3), print(1)], stop], // t1 comes from B2, so t3 must not overwrite it
    [[compute(1), compute(2), print(2)], jump(1)],
  ]);
  expect(local(2)).not.toBe(local(1));
  expect(local(3)).not.toBe(local(1));
});
