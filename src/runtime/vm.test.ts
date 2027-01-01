import { describe, expect, it } from 'vitest';
import { bytecodeFor } from '../../tests/support/phases';
import type { BytecodeInstr, BytecodeProgram } from '../compiler/codegen/vm/bytecode';
import type { BaseValue } from './value';
import { Vm } from './vm';

const number = (value: number): BaseValue => ({ type: 'number', value });

const span = { start: 0, end: 1, line: 4, column: 1 };

function program(...code: BytecodeInstr[]): BytecodeProgram {
  return {
    functions: [{ symbolId: null, name: '<main>', slotNames: ['t1'], code }],
    blame: new Map(code.map((instr) => [instr.id, span])),
  };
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

describe('runtime errors', () => {
  it('stops the program, keeps its output and says where it happened', () => {
    const vm = new Vm(
      program(
        { id: 1, op: 'PUSH', value: number(1) },
        { id: 1, op: 'PRINT', count: 1 },
        { id: 2, op: 'PUSH', value: number(1) },
        { id: 2, op: 'PUSH', value: number(0) },
        { id: 2, op: 'DIV_I' },
        { id: 3, op: 'PUSH', value: number(2) },
        { id: 3, op: 'PRINT', count: 1 },
      ),
    );
    vm.run();
    expect(vm.output).toBe('1\n');
    expect(vm.error).toEqual({
      code: 'E501', severity: 'error', phase: 'runtime', span, args: {},
    });
    expect(vm.step()).toMatchObject({ current: null, frames: [] });
  });

  it('stops a program that runs for too many steps', () => {
    const vm = new Vm(program({ id: 1, op: 'JUMP', target: 0 }), { steps: 100 });
    vm.run();
    expect(vm.error).toMatchObject({ code: 'E507', span });
  });
});

describe('failure', () => {
  it('keeps the place and the machine of a runtime error, which are gone afterwards', () => {
    const source = 'scene f(i: number): number {\n  rakho a = [1, 2];\n  yelo a[i];\n}\nbolo(f(7));';
    const vm = new Vm(bytecodeFor(source));
    vm.run();
    const { failure } = vm;
    if (!failure) throw new Error('The program should fail');
    const { fn, position } = failure.place;
    expect([fn.name, fn.code[position].op]).toEqual(['f', 'GET_INDEX']);
    expect(failure.state).toMatchObject({
      current: fn.code[position],
      frames: ['<main>', 'f'],
      variables: [{ name: 'i', value: number(7) }, {}, { name: 'a' }, { value: null }],
    });
    expect([vm.place, vm.depth]).toEqual([null, 0]);
  });

  it('is null for a program that ends normally', () => {
    const vm = new Vm(addAndPrint);
    vm.run();
    expect(vm.failure).toBeNull();
  });
});

describe('call depth', () => {
  const countDown = (depth: number) =>
    `scene f(n: number) { agar (n > 1) { f(n - 1); } }\nf(${depth});`;

  it('allows exactly the limit, not counting <main>', () => {
    const vm = new Vm(bytecodeFor(countDown(1000)));
    vm.run();
    expect(vm.error).toBeNull();
  });

  it('stops the call after the limit and points at it', () => {
    const source = countDown(1001);
    const vm = new Vm(bytecodeFor(source));
    vm.run();
    expect(vm.error).toMatchObject({
      code: 'E505',
      args: { limit: '1000' },
      span: { start: source.indexOf('f(n - 1)') },
    });
  });
});

describe('array memory', () => {
  const run = (source: string, arraySlots: number) => {
    const vm = new Vm(bytecodeFor(source), { arraySlots });
    vm.run();
    return vm.error?.code;
  };

  it('counts each array as its length plus one', () => {
    expect(run('rakho a = bharo(9, 0); a[0] = 1;', 10)).toBeUndefined();
    expect(run('rakho a = bharo(10, 0); a[0] = 1;', 10)).toBe('E506');
  });

  it('adds up every array made during the run, including empty ones', () => {
    const loop = 'phirse (rakho i = 0; i < 10; i = i + 1) { bharo(0, 0); }';
    expect(run(loop, 10)).toBeUndefined();
    expect(run(loop, 9)).toBe('E506');
    expect(run('kitne([1, 2]); kitne([3]);', 4)).toBe('E506');
  });
});

it('stops a program that prints too many lines, and keeps the lines before that', () => {
  const vm = new Vm(bytecodeFor('jabtak (sahi) {\n  bolo("x");\n}'), { printedLines: 3 });
  vm.run();
  expect(vm.output).toBe('x\nx\nx\n');
  expect(vm.error).toMatchObject({
    code: 'E508',
    args: { limit: '3', unit: '<lines>' },
    span: { line: 2 },
  });
});

it('can run in slices and say where it is', () => {
  const vm = new Vm(bytecodeFor('bolo(1);\nbolo(2);'));
  vm.run(2);
  expect([vm.output, vm.isFinished, vm.currentSpan?.line]).toEqual(['1\n', false, 2]);
  vm.run();
  expect([vm.output, vm.isFinished, vm.currentSpan]).toEqual(['1\n2\n', true, null]);
});

/** Runs with the real limits. `text` is a variable, so the long literal is written only once. */
function runWithText(length: number, source: string) {
  const vm = new Vm(bytecodeFor(`rakho text1 = "${'a'.repeat(length)}";\n${source}`));
  vm.run();
  return vm;
}

describe('printed characters', () => {
  it('allows exactly the limit, counting the line end', () => {
    const vm = runWithText(999_999, 'bolo(text1);');
    expect(vm.error).toBeNull();
    expect(vm.output).toHaveLength(1_000_000);
  });

  it('stops before the print that passes the limit', () => {
    const vm = runWithText(999_998, 'bolo(text1);\nbolo("");\nbolo("");');
    expect(vm.output).toHaveLength(1_000_000);
    expect(vm.error).toMatchObject({
      code: 'E508',
      args: { limit: '1000000', unit: '<characters>' },
      span: { line: 4 },
    });
  });

  it('counts the spaces between values', () => {
    expect(runWithText(499_999, 'bolo(text1, text1);').error).toBeNull();
    expect(runWithText(500_000, 'bolo(text1, text1);').error).toMatchObject({ code: 'E508' });
  });
});

describe('text limits', () => {
  it('allows one text of exactly the limit, and stops the join just over it', () => {
    expect(runWithText(999_999, 'rakho b = text1 + "b"; bolo(b == "");').error).toBeNull();
    expect(runWithText(999_999, 'bolo(1);\nrakho b = text1 +\n "bb";')).toMatchObject({
      output: '1\n',
      error: { code: 'E509', args: {}, span: { line: 3 } },
    });
  });

  it('allows exactly the total for one run, where each text costs its length plus 16', () => {
    const joins = (count: number) =>
      `phirse (rakho i = 0; i < ${count}; i = i + 1) { rakho b = text1 + ""; }`;
    expect(runWithText(999_984, joins(50)).error).toBeNull();
    expect(runWithText(999_984, joins(51)).error).toMatchObject({ code: 'E509' });
  });

  it('counts text(x) the same way, but not literals', () => {
    const run = (source: string, textUnits: number) => {
      const vm = new Vm(bytecodeFor(source), { textUnits });
      vm.run();
      return vm.error?.code;
    };
    expect(run('rakho a = text(123); rakho b = text("45"); bolo("free");', 19 + 18)).toBeUndefined();
    expect(run('rakho a = text(123); rakho b = text("45"); bolo("free");', 19 + 17)).toBe('E509');
  });
});
