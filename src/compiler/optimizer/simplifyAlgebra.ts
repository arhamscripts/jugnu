import type { Instr, Operand } from '../shared/types';
import { instructionPass } from './pass';

/** Uses rules that hold for every value: `t1 = x * 1` becomes `t1 = x`. */
export const simplifyAlgebra = instructionPass('algebraic-simplification', simplify);

function simplify(instr: Instr): Instr {
  if (instr.op !== 'binary') return instr;
  const value = simplerValue(instr.operator, instr.left, instr.right);
  if (!value) return instr;
  const { id, origins, dest } = instr;
  return { id, origins, op: 'copy', dest, value };
}

/**
 * `decimal` has fewer rules. `x * 0` is NaN when x is NaN or Infinity, and `x + 0` turns -0
 * into 0, which shows up in `1 / x`.
 */
function simplerValue(operator: string, left: Operand, right: Operand): Operand | null {
  switch (operator) {
    case '+':
      if (isConstant(right, 'number', 0)) return left;
      return isConstant(left, 'number', 0) ? right : null;
    case '*':
      if (isConstant(right, 'number', 0)) return right;
      if (isConstant(left, 'number', 0)) return left;
      if (isOne(right)) return left;
      return isOne(left) ? right : null;
    case '/':
      return isConstant(right, 'decimal', 1) ? left : null;
    default:
      return null;
  }
}

function isOne(operand: Operand): boolean {
  return isConstant(operand, 'number', 1) || isConstant(operand, 'decimal', 1);
}

function isConstant(operand: Operand, type: 'number' | 'decimal', value: number): boolean {
  return operand.kind === 'const' && operand.type === type && operand.value === value;
}
