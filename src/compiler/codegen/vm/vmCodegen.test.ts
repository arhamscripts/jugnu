import { describe, expect, it } from 'vitest';
import { bytecodeFor, buildSource } from '../../../../tests/support/phases';
import { optimize } from '../../optimizer/optimize';
import { formatBytecode } from './bytecode';

function bytecodeText(source: string, useOptimizer = false): string[] {
  const { program, ir } = buildSource(source);
  const finalIR = useOptimizer ? optimize(ir).ir : ir;
  return bytecodeFor(program, finalIR).functions[0].code.map(formatBytecode);
}

describe('generateBytecode', () => {
  it('pushes both operands, adds them and stores the result', () => {
    expect(bytecodeText('bolo(2 + 3);')).toEqual([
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
    expect(bytecodeText('bolo(2 + 3);', true)).toEqual([
      'PUSH 5',
      'STORE 0',
      'LOAD 0',
      'PRINT 1',
      'RETURN',
    ]);
  });

  it('gives each temp its own slot', () => {
    const { program, ir } = buildSource('bolo(1 + 2 + 3);');
    const { slotNames } = bytecodeFor(program, ir).functions[0];
    expect(slotNames).toEqual(['t1', 't2']);
  });

  it('keeps the id of the IR instruction on every bytecode instruction', () => {
    const { program, ir } = buildSource('bolo(2 + 3);');
    const [add, print] = ir.functions[0].blocks[0].instrs;
    const end = ir.functions[0].blocks[0].terminator;
    expect(bytecodeFor(program, ir).functions[0].code.map((instr) => instr.id)).toEqual([
      add.id, add.id, add.id, add.id, print.id, print.id, end.id,
    ]);
  });

  it('gives two variables with the same name different slots', () => {
    const { program, ir } = buildSource('rakho x = 1; { rakho x = 2; bolo(x); } bolo(x);');
    expect(bytecodeFor(program, ir).functions[0].slotNames).toEqual(['x', 'x']);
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
    expect(bytecodeText(`bolo(${source});`)).toContain(op);
  });

  it('blames the whole operation for a runtime error', () => {
    const { program, ir } = buildSource('bolo(1,\n 8 / 0);');
    const { blame } = bytecodeFor(program, ir);
    expect(blame.get(ir.functions[0].blocks[0].instrs[0].id)).toMatchObject({ line: 2, column: 2 });
  });

  it('throws for an operator that no type check would allow', () => {
    const { program, ir } = buildSource('bolo(2 + 3);');
    const [add] = ir.functions[0].blocks[0].instrs;
    if (add.op !== 'binary') throw new Error('Expected a binary instruction');
    add.operator = '&';
    expect(() => bytecodeFor(program, ir)).toThrow('no instruction for & on number');
  });

  it('turns block numbers into addresses, for jumps in both directions', () => {
    expect(bytecodeText('jabtak (galat) { bolo(1); }')).toEqual([
      'JUMP 1',
      'PUSH galat', 'JUMP_IF_FALSE 7', 'JUMP 4',
      'PUSH 1', 'PRINT 1', 'JUMP 1',
      'RETURN',
    ]);
  });
});
