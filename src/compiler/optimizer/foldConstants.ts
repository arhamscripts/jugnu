import {
  addInt32, divInt32, modInt32, mulInt32, negInt32, subInt32, truncateToInt32,
} from '../../runtime/int32';
import { formatValue, makeValue, type BaseValue } from '../../runtime/value';
import type { BaseType, Instr, Operand } from '../shared/types';
import { instructionPass } from './pass';

const MAX_FOLDED_TEXT = 1000; // SPEC section 7.4; longer results would fill the compiled program

/** Does work on constants while compiling: `t1 = 2 * 10` becomes `t1 = 20`. */
export const foldConstants = instructionPass('constant-folding', fold);

function fold(instr: Instr): Instr {
  const value = evaluate(instr);
  if (value === null || !('dest' in instr) || !instr.dest) return instr;
  const { id, origins, dest } = instr;
  return { id, origins, op: 'copy', dest, value: { kind: 'const', ...value } };
}

/** The result, or null if it is not known yet or must be left to the running program. */
function evaluate(instr: Instr): BaseValue | null {
  if (instr.op === 'binary') {
    const left = constant(instr.left);
    const right = constant(instr.right);
    return left && right && evaluateBinary(instr.operator, left, right);
  }
  if (instr.op === 'unary') {
    const value = constant(instr.value);
    return value && evaluateUnary(value);
  }
  if (instr.op === 'cast') {
    const value = constant(instr.value);
    return value && evaluateCast(instr.to, value);
  }
  return null;
}

function constant(operand: Operand): BaseValue | null {
  return operand.kind === 'const' ? makeValue(operand.type, operand.value) : null;
}

function evaluateBinary(operator: string, left: BaseValue, right: BaseValue): BaseValue | null {
  if (operator === '==') return yesno(left.value === right.value);
  if (operator === '!=') return yesno(left.value !== right.value);
  if (left.type === 'text' && right.type === 'text') {
    const length = left.value.length + right.value.length;
    return length > MAX_FOLDED_TEXT ? null : { type: 'text', value: left.value + right.value };
  }
  if (typeof left.value !== 'number' || typeof right.value !== 'number') return null;
  const compared = compare(operator, left.value, right.value);
  if (compared !== null) return yesno(compared);
  return left.type === 'decimal'
    ? decimalMaths(operator, left.value, right.value)
    : numberMaths(operator, left.value, right.value);
}

function compare(operator: string, left: number, right: number): boolean | null {
  switch (operator) {
    case '<':
      return left < right;
    case '<=':
      return left <= right;
    case '>':
      return left > right;
    case '>=':
      return left >= right;
    default:
      return null;
  }
}

function decimalMaths(operator: string, left: number, right: number): BaseValue | null {
  const decimal = (value: number): BaseValue => ({ type: 'decimal', value });
  switch (operator) {
    case '+':
      return decimal(left + right);
    case '-':
      return decimal(left - right);
    case '*':
      return decimal(left * right);
    case '/':
      return decimal(left / right);
    default:
      return null;
  }
}

/** Uses the same functions as the VM, so folding cannot wrap or round differently. */
function numberMaths(operator: string, left: number, right: number): BaseValue | null {
  const number = (value: number): BaseValue => ({ type: 'number', value });
  switch (operator) {
    case '+':
      return number(addInt32(left, right));
    case '-':
      return number(subInt32(left, right));
    case '*':
      return number(mulInt32(left, right));
    // Dividing by zero stays in the program, which must stop there with E501.
    case '/':
      return right === 0 ? null : number(divInt32(left, right));
    case '%':
      return right === 0 ? null : number(modInt32(left, right));
    default:
      return null;
  }
}

function evaluateUnary(value: BaseValue): BaseValue | null {
  switch (value.type) {
    case 'number':
      return { type: 'number', value: negInt32(value.value) };
    case 'decimal':
      return { type: 'decimal', value: -value.value };
    case 'yesno':
      return yesno(!value.value);
    case 'text':
      return null;
  }
}

function evaluateCast(to: BaseType, value: BaseValue): BaseValue | null {
  if (to === 'text') return { type: 'text', value: formatValue(value) };
  if (typeof value.value !== 'number') return null;
  if (to === 'decimal') return { type: 'decimal', value: value.value };
  // Null if it does not fit, so that the running program stops there with E504.
  const whole = truncateToInt32(value.value);
  return whole === null ? null : { type: 'number', value: whole };
}

function yesno(value: boolean): BaseValue {
  return { type: 'yesno', value };
}
