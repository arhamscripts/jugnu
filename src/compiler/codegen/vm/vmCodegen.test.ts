import { describe, expect, it } from 'vitest';
import { buildIR } from '../../ir/buildIR';
import { lex } from '../../lexer/lexer';
import { optimize } from '../../optimizer/optimize';
import { parse } from '../../parser/parser';
import { analyze } from '../../semantic/analyze';
import type { IRProgram } from '../../shared/types';
import { formatBytecode } from './bytecode';
import { generateBytecode } from './generateBytecode';

function irFor(source: string) {
  const { program } = parse(lex(source).tokens);
  return buildIR(program, analyze(program));
}

const bytecodeText = (ir: IRProgram) => generateBytecode(ir).functions[0].code.map(formatBytecode);

describe('generateBytecode', () => {
  it('pushes both operands, adds them and stores the result', () => {
    expect(bytecodeText(irFor('bolo(2 + 3);'))).toEqual([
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
    expect(bytecodeText(optimize(irFor('bolo(2 + 3);')).ir)).toEqual([
      'PUSH 5',
      'STORE 0',
      'LOAD 0',
      'PRINT 1',
      'RETURN',
    ]);
  });

  it('gives each temp its own slot', () => {
    const { slotNames } = generateBytecode(irFor('bolo(1 + 2 + 3);')).functions[0];
    expect(slotNames).toEqual(['t1', 't2']);
  });

  it('keeps the id of the IR instruction on every bytecode instruction', () => {
    const ir = irFor('bolo(2 + 3);');
    const [add, print] = ir.functions[0].blocks[0].instrs;
    const end = ir.functions[0].blocks[0].terminator;
    expect(generateBytecode(ir).functions[0].code.map((instr) => instr.id)).toEqual([
      add.id, add.id, add.id, add.id, print.id, print.id, end.id,
    ]);
  });

  it('throws for an operator that is not built yet', () => {
    const ir = irFor('bolo(2 + 3);');
    const [add] = ir.functions[0].blocks[0].instrs;
    if (add.op !== 'binary') throw new Error('Expected a binary instruction');
    add.operator = '*';
    expect(() => generateBytecode(ir)).toThrow('operator * is not supported yet');
  });
});
