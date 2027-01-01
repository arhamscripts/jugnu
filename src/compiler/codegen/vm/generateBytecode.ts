import { notBuiltYet } from '../../shared/bug';
import type { Dest, Instr, IRFunction, IRProgram, Operand, Terminator } from '../../shared/types';
import type { BytecodeFunction, BytecodeInstr, BytecodeProgram } from './bytecode';

/** Turns three-address code into instructions for the stack machine. */
export function generateBytecode(ir: IRProgram): BytecodeProgram {
  return { functions: ir.functions.map(generateFunction) };
}

function generateFunction(fn: IRFunction): BytecodeFunction {
  const code: BytecodeInstr[] = [];
  const slotNames: string[] = [];

  /** The slot for a temp. A temp gets the next free slot the first time it is seen. */
  function slotFor(place: Dest): number {
    if (place.kind === 'var') return notBuiltYet('a variable');
    const name = `t${place.id}`;
    const existing = slotNames.indexOf(name);
    return existing === -1 ? slotNames.push(name) - 1 : existing;
  }

  function push(id: number, operand: Operand): void {
    if (operand.kind === 'const') {
      const { type, value } = operand;
      code.push({ id, op: 'PUSH', value: { type, value } });
    } else {
      code.push({ id, op: 'LOAD', slot: slotFor(operand) });
    }
  }

  function generateInstr(instr: Instr | Terminator): void {
    const { id } = instr;
    switch (instr.op) {
      case 'binary':
        if (instr.operator !== '+') return notBuiltYet(`operator ${instr.operator}`);
        push(id, instr.left);
        push(id, instr.right);
        code.push({ id, op: 'ADD_I' }, { id, op: 'STORE', slot: slotFor(instr.dest) });
        return;
      case 'copy':
        push(id, instr.value);
        code.push({ id, op: 'STORE', slot: slotFor(instr.dest) });
        return;
      case 'print':
        for (const arg of instr.args) push(id, arg);
        code.push({ id, op: 'PRINT', count: instr.args.length });
        return;
      case 'return':
        if (instr.value) return notBuiltYet('returning a value');
        code.push({ id, op: 'RETURN' });
        return;
      case 'unary':
      case 'cast':
      case 'call':
      case 'newArray':
      case 'fillArray':
      case 'load':
      case 'store':
      case 'length':
      case 'jump':
      case 'branch':
        return notBuiltYet(instr.op);
    }
  }

  for (const block of fn.blocks) {
    block.instrs.forEach(generateInstr);
    generateInstr(block.terminator);
  }
  return { symbolId: fn.symbolId, name: fn.name, slotNames, code };
}
