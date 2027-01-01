import { describe, expect, it } from 'vitest';
import type { BytecodeInstr, BytecodeProgram } from '../compiler/codegen/vm/bytecode';
import { formatValue, type Value } from './value';
import { Vm } from './vm';

const number = (value: number): Value => ({ type: 'number', value });

function program(...code: BytecodeInstr[]): BytecodeProgram {
  return { functions: [{ symbolId: null, name: '<main>', slotNames: ['t1'], code }] };
}

const addAndPrint = program(
  { id: 1, op: 'PUSH', value: number(2) },
  { id: 1, op: 'PUSH', value: number(3) },
  { id: 1, op: 'ADD_I' },
  { id: 1, op: 'STORE', slot: 0 },
  { id: 2, op: 'LOAD', slot: 0 },
  { id: 2, op: 'PRINT', count: 1 },
  { id: 3, op: 'RETURN' },
);

describe('run', () => {
  it('prints 5 for 2 + 3', () => {
    const vm = new Vm(addAndPrint);
    vm.run();
    expect(vm.output).toBe('5\n');
  });

  it('prints several values in order, separated by one space', () => {
    const vm = new Vm(
      program(
        { id: 1, op: 'PUSH', value: number(1) },
        { id: 1, op: 'PUSH', value: number(2) },
        { id: 1, op: 'PRINT', count: 2 },
        { id: 2, op: 'RETURN' },
      ),
    );
    vm.run();
    expect(vm.output).toBe('1 2\n');
  });

  it('throws on an empty stack, because only a compiler bug can cause it', () => {
    const vm = new Vm(program({ id: 1, op: 'ADD_I' }));
    expect(() => vm.run()).toThrow('empty stack');
  });
});

describe('step', () => {
  it('runs one instruction at a time and shows the machine after each', () => {
    const vm = new Vm(addAndPrint);
    expect(vm.step()).toEqual({
      current: addAndPrint.functions[0].code[1],
      stack: [number(2)],
      variables: [{ name: 't1', value: null }],
      frames: ['<main>'],
    });
    vm.step();
    expect(vm.step().stack).toEqual([number(5)]);
    expect(vm.step()).toMatchObject({ stack: [], variables: [{ name: 't1', value: number(5) }] });
  });

  it('has no current instruction or frames once the program ends, and stays there', () => {
    const vm = new Vm(addAndPrint);
    vm.run();
    expect(vm.step()).toEqual({ current: null, stack: [], variables: [], frames: [] });
    expect(vm.output).toBe('5\n');
  });
});

it('formatValue throws for a type that is not built yet', () => {
  expect(formatValue(number(-7))).toBe('-7');
  expect(() => formatValue({ type: 'decimal', value: 4 })).toThrow('not supported yet');
});
