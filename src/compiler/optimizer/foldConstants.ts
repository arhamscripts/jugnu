import { addInt32 } from '../../runtime/int32';
import type { Instr, Operand } from '../shared/types';
import { instructionPass } from './pass';

/** Does maths on constants while compiling: `t1 = 2 + 3` becomes `t1 = 5`. */
export const foldConstants = instructionPass('constant-folding', fold);

function fold(instr: Instr): Instr {
  if (instr.op !== 'binary' || instr.operator !== '+') return instr;

  const left = numberConstant(instr.left);
  const right = numberConstant(instr.right);
  if (left === null || right === null) return instr;

  const { id, origins, dest } = instr;
  const value: Operand = { kind: 'const', type: 'number', value: addInt32(left, right) };
  return { id, origins, op: 'copy', dest, value };
}

function numberConstant(operand: Operand): number | null {
  const isNumber = operand.kind === 'const' && operand.type === 'number';
  return isNumber && typeof operand.value === 'number' ? operand.value : null;
}
