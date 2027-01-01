import { liveVariables } from '../ir/liveness';
import { destOf, operandsOf, operandType, placeKey } from '../ir/operands';
import type { BasicBlock, Instr, Operand } from '../shared/types';
import type { OnChange, Pass } from './pass';

/** Removes instructions whose result is never read. */
export const removeDeadCode: Pass = {
  name: 'dead-code-elimination',
  run(fn, onChange) {
    const live = liveVariables(fn).atEnd;
    return {
      ...fn,
      blocks: fn.blocks.map((block) => removeInBlock(block, live.get(block.id), onChange)),
    };
  },
};

function removeInBlock(
  block: BasicBlock,
  liveAfter: ReadonlySet<string> | undefined,
  onChange: OnChange,
): BasicBlock {
  const live = new Set(liveAfter);
  const addReads = (operands: Operand[]) => {
    for (const operand of operands) if (operand.kind !== 'const') live.add(placeKey(operand));
  };
  addReads(operandsOf(block.terminator));

  // Backwards, so that removing a read can also make the write before it dead.
  const kept: Instr[] = [];
  for (const instr of block.instrs.toReversed()) {
    const dest = destOf(instr);
    const isUseless = dest !== undefined && (!live.has(placeKey(dest)) || copiesItself(instr));
    if (isUseless && canRemove(instr)) {
      onChange(instr, null);
      continue;
    }
    kept.push(instr);
    if (dest) live.delete(placeKey(dest));
    addReads(operandsOf(instr));
  }
  return { ...block, instrs: kept.reverse() };
}

/** `x = x`, which propagation can leave behind. */
function copiesItself(instr: Instr): boolean {
  if (instr.op !== 'copy' || instr.value.kind === 'const') return false;
  return placeKey(instr.value) === placeKey(instr.dest);
}

/**
 * Whether the program behaves the same without this instruction. One that could raise a runtime
 * error must stay, because the error is part of the behaviour. Running out of memory for arrays
 * or text does not count: using less memory is allowed (SPEC section 7.4).
 */
function canRemove(instr: Instr): boolean {
  switch (instr.op) {
    case 'copy':
    case 'unary':
    case 'length':
    case 'newArray':
      return true;
    case 'binary': {
      const canDivideByZero =
        ['/', '%'].includes(instr.operator) && isNumber(instr.left) && !isNonZero(instr.right);
      return !canDivideByZero;
    }
    case 'cast':
      return instr.to !== 'number' || isNumber(instr.value); // a decimal may not fit (E504)
    case 'fillArray':
      return instr.size.kind === 'const' && Number(instr.size.value) >= 0; // or else E503
    case 'load':
    case 'store':
    case 'call':
    case 'print':
      return false;
  }
}

function isNumber(operand: Operand): boolean {
  const type = operandType(operand);
  return type.kind === 'base' && type.name === 'number';
}

function isNonZero(operand: Operand): boolean {
  return operand.kind === 'const' && operand.value !== 0;
}
