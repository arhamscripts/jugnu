import type { Dest, Instr, Operand, Terminator, Type } from '../shared/types';

/** Identifies a variable or temp. Shadowing can give two variables one name, so names do not. */
export function placeKey(place: Dest): string {
  return place.kind === 'var' ? `v${place.symbolId}` : `t${place.id}`;
}

export function operandType(operand: Operand): Type {
  return operand.kind === 'const' ? { kind: 'base', name: operand.type } : operand.type;
}

/** The variable or temp an instruction writes. */
export function destOf(instr: Instr): Dest | undefined {
  return instr.op === 'print' || instr.op === 'store' ? undefined : instr.dest;
}

/** The values an instruction reads, in the order it reads them. */
export function operandsOf(instr: Instr | Terminator): Operand[] {
  switch (instr.op) {
    case 'binary':
      return [instr.left, instr.right];
    case 'unary':
    case 'copy':
    case 'cast':
      return [instr.value];
    case 'call':
    case 'print':
      return instr.args;
    case 'newArray':
      return instr.elements;
    case 'fillArray':
      return [instr.size, instr.value];
    case 'load':
      return [instr.array, instr.index];
    case 'store':
      return [instr.array, instr.index, instr.value];
    case 'length':
      return [instr.array];
    case 'jump':
      return [];
    case 'branch':
      return [instr.cond];
    case 'return':
      return instr.value ? [instr.value] : [];
  }
}

type Change = (operand: Operand) => Operand;

/** A copy of an instruction with `change` applied to each value it reads. */
export function mapOperands(instr: Instr, change: Change): Instr {
  switch (instr.op) {
    case 'binary':
      return { ...instr, left: change(instr.left), right: change(instr.right) };
    case 'unary':
    case 'copy':
    case 'cast':
      return { ...instr, value: change(instr.value) };
    case 'call':
    case 'print':
      return { ...instr, args: instr.args.map(change) };
    case 'newArray':
      return { ...instr, elements: instr.elements.map(change) };
    case 'fillArray':
      return { ...instr, size: change(instr.size), value: change(instr.value) };
    case 'load':
      return { ...instr, array: change(instr.array), index: change(instr.index) };
    case 'store': {
      const { array, index, value } = instr;
      return { ...instr, array: change(array), index: change(index), value: change(value) };
    }
    case 'length':
      return { ...instr, array: change(instr.array) };
  }
}

/** The same for the instruction that ends a block. */
export function mapTerminatorOperands(terminator: Terminator, change: Change): Terminator {
  switch (terminator.op) {
    case 'jump':
      return terminator;
    case 'branch':
      return { ...terminator, cond: change(terminator.cond) };
    case 'return':
      return terminator.value ? { ...terminator, value: change(terminator.value) } : terminator;
  }
}
