import { notBuiltYet } from '../shared/bug';
import type { Instr, IRFunction, Operand, Terminator } from '../shared/types';

/** Writes one instruction the way SPEC section 8 shows it, such as `t1 = 2 + 3`. */
export function formatInstr(instr: Instr | Terminator): string {
  switch (instr.op) {
    case 'binary': {
      const { dest, left, operator, right } = instr;
      return `${formatOperand(dest)} = ${formatOperand(left)} ${operator} ${formatOperand(right)}`;
    }
    case 'copy':
      return `${formatOperand(instr.dest)} = ${formatOperand(instr.value)}`;
    case 'print':
      return `print ${instr.args.map(formatOperand).join(', ')}`;
    case 'return':
      return instr.value ? `return ${formatOperand(instr.value)}` : 'return';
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

export function formatFunction(fn: IRFunction): string[] {
  return fn.blocks.flatMap((block) => [...block.instrs, block.terminator].map(formatInstr));
}

function formatOperand(operand: Operand): string {
  switch (operand.kind) {
    case 'const':
      return String(operand.value);
    case 'temp':
      return `t${operand.id}`;
    case 'var':
      return operand.name;
  }
}
