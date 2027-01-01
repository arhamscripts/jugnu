import { destOf, operandsOf, placeKey } from '../ir/operands';
import type { BasicBlock, Dest, Instr, Operand } from '../shared/types';
import type { OnChange, Pass } from './pass';
import { Versions } from './versions';

/**
 * Computes a repeated expression once: after `t1 = a * b`, `t2 = a * b` becomes `t2 = t1`.
 * Like copy propagation, it looks at one block at a time.
 */
export const shareSubexpressions: Pass = {
  name: 'common-subexpressions',
  run: (fn, onChange) => ({
    ...fn,
    blocks: fn.blocks.map((block) => shareInBlock(block, onChange)),
  }),
};

function shareInBlock(block: BasicBlock, onChange: OnChange): BasicBlock {
  const versions = new Versions();
  const results = new Map<string, { place: Dest; version: number }>();
  let arrayVersion = 0; // changes when an array element may have been written

  const instrs = block.instrs.map((instr): Instr => {
    // A called function can change the elements of an array it was given.
    if (instr.op === 'store' || instr.op === 'call') arrayVersion++;

    const key = expressionKey(instr, versions, arrayVersion);
    const earlier = key === null ? undefined : results.get(key);
    const dest = destOf(instr);
    let improved = instr;
    if (dest && earlier && versions.of(earlier.place) === earlier.version) {
      const { id, origins } = instr;
      improved = { id, origins, op: 'copy', dest, value: earlier.place };
      onChange(instr, improved);
    }
    if (dest) {
      versions.written(dest);
      if (key !== null && improved === instr) {
        results.set(key, { place: dest, version: versions.of(dest) });
      }
    }
    return improved;
  });
  return { ...block, instrs };
}

/**
 * Two instructions with the same key give the same result. Null means it must not be shared:
 * calls can print, and two arrays with equal elements are still two different arrays.
 */
function expressionKey(instr: Instr, versions: Versions, arrayVersion: number): string | null {
  const operands = operandsOf(instr).map((operand) => operandKey(operand, versions));
  switch (instr.op) {
    case 'binary':
    case 'unary':
      return JSON.stringify([instr.op, instr.operator, ...operands]);
    case 'cast':
      return JSON.stringify([instr.op, instr.to, ...operands]);
    case 'length': // an array never changes its length
      return JSON.stringify([instr.op, ...operands]);
    case 'load':
      return JSON.stringify([instr.op, String(arrayVersion), ...operands]);
    case 'copy':
    case 'call':
    case 'print':
    case 'newArray':
    case 'fillArray':
    case 'store':
      return null;
  }
}

function operandKey(operand: Operand, versions: Versions): string {
  // The version is part of the key, so `x + 1` no longer matches once x has changed.
  if (operand.kind !== 'const') return `${placeKey(operand)}@${versions.of(operand)}`;
  // String(-0) is "0", but 1 / -0 and 1 / 0 are different.
  const text = Object.is(operand.value, -0) ? '-0' : String(operand.value);
  return `${operand.type} ${text}`;
}
