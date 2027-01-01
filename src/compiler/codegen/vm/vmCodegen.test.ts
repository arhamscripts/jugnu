import { describe, expect, it } from 'vitest';
import { bytecodeFor, buildSource } from '../../../../tests/support/phases';
import { formatBytecode } from './bytecode';
import { generateBytecode } from './generateBytecode';

const bytecodeText = (source: string, useOptimizer = false) =>
  bytecodeFor(source, useOptimizer).functions.map(({ code }) => code.map(formatBytecode));

describe('generateBytecode', () => {
  it('pushes both operands, adds them and stores the result', () => {
    expect(bytecodeText('bolo(2 + 3);')[0]).toEqual([
      'PUSH 2',
      'PUSH 3',
      'ADD_I',
      'STORE 0',
      'LOAD 0',
      'PRINT 1',
      'RETURN',
    ]);
  });

  it('has no addition left after constant folding', () => {
    expect(bytecodeText('bolo(2 + 3);', true)[0]).toEqual([
      'PUSH 5',
      'STORE 0',
      'PUSH 5',
      'PRINT 1',
      'RETURN',
    ]);
  });

  it('gives each temp its own slot', () => {
    const { slotNames } = bytecodeFor('bolo(1 + 2 + 3);').functions[0];
    expect(slotNames).toEqual(['t1', 't2']);
  });

  it('keeps the id of the IR instruction on every bytecode instruction', () => {
    const { ir } = buildSource('bolo(2 + 3);');
    const [add, print] = ir.functions[0].blocks[0].instrs;
    const end = ir.functions[0].blocks[0].terminator;
    expect(bytecodeFor('bolo(2 + 3);').functions[0].code.map((instr) => instr.id)).toEqual([
      add.id, add.id, add.id, add.id, print.id, print.id, end.id,
    ]);
  });

  it('gives two variables with the same name different slots', () => {
    const source = 'rakho x = 1; { rakho x = 2; bolo(x); } bolo(x);';
    expect(bytecodeFor(source).functions[0].slotNames).toEqual(['x', 'x']);
  });

  it.each([
    ['7 / 2', 'DIV_I'],
    ['7.0 / 2.0', 'DIV_F'],
    ['"a" + "b"', 'CONCAT'],
    ['"a" == "b"', 'EQ'],
    ['-5', 'NEG_I'],
    ['-5.0', 'NEG_F'],
    ['nahi sahi', 'NOT'],
    ['number(2.5)', 'TO_I'],
    ['1 < 2.5', 'TO_F'],
  ])('%s uses %s', (source, op) => {
    expect(bytecodeText(`bolo(${source});`)[0]).toContain(op);
  });

  it('blames the whole operation for a runtime error', () => {
    const source = 'bolo(1,\n 8 / 0);';
    const { ir } = buildSource(source);
    const { blame } = bytecodeFor(source);
    expect(blame.get(ir.functions[0].blocks[0].instrs[0].id)).toMatchObject({ line: 2, column: 2 });
  });

  it('throws for an operator that no type check would allow', () => {
    const { ir, semantic } = buildSource('bolo(2 + 3);');
    const [add] = ir.functions[0].blocks[0].instrs;
    if (add.op !== 'binary') throw new Error('Expected a binary instruction');
    add.operator = '&';
    expect(() => generateBytecode(ir, semantic.symbols, new Map())).toThrow('no instruction for & on number');
  });

  it('turns block numbers into addresses, for jumps in both directions', () => {
    expect(bytecodeText('jabtak (galat) { bolo(1); }')[0]).toEqual([
      'JUMP 1',
      'PUSH galat', 'JUMP_IF_FALSE 7', 'JUMP 4',
      'PUSH 1', 'PRINT 1', 'JUMP 1',
      'RETURN',
    ]);
  });

  it('puts parameters in the first slots and returns the value on the stack', () => {
    const [main, add] = bytecodeText(
      'scene add(a: number, b: number): number { yelo a + b; } bolo(add(1, 2));',
    );
    expect(main).toEqual([
      'PUSH 1', 'PUSH 2', 'CALL add 2', 'STORE 0', 'LOAD 0', 'PRINT 1', 'RETURN',
    ]);
    expect(add).toEqual(['LOAD 0', 'LOAD 1', 'ADD_I', 'STORE 2', 'LOAD 2', 'RETURN_VALUE']);
  });

  it('removes a result that nobody uses, but only if there is one', () => {
    const source = 'scene f(): number { yelo 1; } scene g() { } f(); g();';
    expect(bytecodeText(source)[0]).toEqual(['CALL f 0', 'POP', 'CALL g 0', 'RETURN']);
  });
});
