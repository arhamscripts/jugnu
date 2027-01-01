import { formatValue, makeValue } from '../../runtime/value';
import type { Instr, IRFunction, Operand, SymbolInfo, Terminator } from '../shared/types';

/**
 * Writes one instruction the way SPEC section 8 shows it, such as `t1 = 2 + 3`.
 * The symbols supply the names of called functions.
 */
export function formatInstr(instr: Instr | Terminator, symbols: readonly SymbolInfo[]): string {
  switch (instr.op) {
    case 'binary': {
      const { dest, left, operator, right } = instr;
      return `${formatOperand(dest)} = ${formatOperand(left)} ${operator} ${formatOperand(right)}`;
    }
    case 'unary': {
      const operator = instr.operator === 'neg' ? '-' : 'nahi ';
      return `${formatOperand(instr.dest)} = ${operator}${formatOperand(instr.value)}`;
    }
    case 'copy':
      return `${formatOperand(instr.dest)} = ${formatOperand(instr.value)}`;
    case 'cast':
      return `${formatOperand(instr.dest)} = ${instr.to}(${formatOperand(instr.value)})`;
    case 'print':
      return `print ${formatList(instr.args)}`;
    case 'return':
      return instr.value ? `return ${formatOperand(instr.value)}` : 'return';
    case 'jump':
      return `jump B${instr.target}`;
    case 'branch':
      return `if ${formatOperand(instr.cond)} jump B${instr.ifTrue} else B${instr.ifFalse}`;
    case 'call': {
      const call = `${symbols[instr.fn].name}(${formatList(instr.args)})`;
      return instr.dest ? `${formatOperand(instr.dest)} = ${call}` : call;
    }
    case 'newArray':
      return `${formatOperand(instr.dest)} = [${formatList(instr.elements)}]`;
    case 'fillArray':
      return `${formatOperand(instr.dest)} = bharo(${formatList([instr.size, instr.value])})`;
    case 'load':
      return `${formatOperand(instr.dest)} = ${formatElement(instr.array, instr.index)}`;
    case 'store':
      return `${formatElement(instr.array, instr.index)} = ${formatOperand(instr.value)}`;
    case 'length':
      return `${formatOperand(instr.dest)} = kitne(${formatOperand(instr.array)})`;
  }
}

export interface FormattedBlock {
  label: string | null; // null when the function has only one block, so nothing jumps to it
  lines: string[];
}

export function formatBlocks(fn: IRFunction, symbols: readonly SymbolInfo[]): FormattedBlock[] {
  return fn.blocks.map(({ id, instrs, terminator }) => ({
    label: fn.blocks.length > 1 ? `B${id}:` : null,
    lines: [...instrs, terminator].map((instr) => formatInstr(instr, symbols)),
  }));
}

/** All the lines of a function, with its labels in between. */
export function formatFunction(fn: IRFunction, symbols: readonly SymbolInfo[]): string[] {
  return formatBlocks(fn, symbols).flatMap(({ label, lines }) =>
    label === null ? lines : [label, ...lines],
  );
}

function formatOperand(operand: Operand): string {
  switch (operand.kind) {
    case 'const': {
      const text = formatValue(makeValue(operand.type, operand.value));
      // Quotes show where text starts and ends, and tell "5" apart from 5.
      return operand.type === 'text' ? JSON.stringify(text) : text;
    }
    case 'temp':
      return `t${operand.id}`;
    case 'var':
      return operand.name;
  }
}

function formatElement(array: Operand, index: Operand): string {
  return `${formatOperand(array)}[${formatOperand(index)}]`;
}

function formatList(operands: Operand[]): string {
  return operands.map(formatOperand).join(', ');
}
