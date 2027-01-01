import { destOf, mapOperands, mapTerminatorOperands, operandsOf, placeKey } from '../ir/operands';
import type { BasicBlock, Operand } from '../shared/types';
import type { OnChange, Pass } from './pass';
import { Versions } from './versions';

/**
 * Uses a value directly instead of reading it through a copy: after `x = 5`, `t1 = x + y`
 * becomes `t1 = 5 + y`. It forgets everything at the end of a block, because the next block
 * can also be reached from somewhere else, where `x` may be different.
 */
export const propagateCopies: Pass = {
  name: 'copy-propagation',
  run: (fn, onChange) => ({
    ...fn,
    blocks: fn.blocks.map((block) => propagateInBlock(block, onChange)),
  }),
};

function propagateInBlock(block: BasicBlock, onChange: OnChange): BasicBlock {
  const versions = new Versions();
  const copies = new Map<string, { value: Operand; version: number }>();

  function original(operand: Operand): Operand {
    if (operand.kind === 'const') return operand;
    const copy = copies.get(placeKey(operand));
    // After `x = y; y = 1`, x still has the old value of y, so the copy cannot be used.
    return copy && versions.of(copy.value) === copy.version ? copy.value : operand;
  }
  const changes = (operand: Operand) => original(operand) !== operand;

  const instrs = block.instrs.map((instr) => {
    let improved = instr;
    if (operandsOf(instr).some(changes)) {
      improved = mapOperands(instr, original);
      onChange(instr, improved);
    }
    const dest = destOf(improved);
    if (dest) {
      versions.written(dest);
      copies.delete(placeKey(dest));
    }
    if (improved.op === 'copy' && !isSamePlace(improved.value, improved.dest)) {
      const { value } = improved;
      copies.set(placeKey(improved.dest), { value, version: versions.of(value) });
    }
    return improved;
  });

  let terminator = block.terminator;
  if (operandsOf(terminator).some(changes)) {
    terminator = mapTerminatorOperands(terminator, original);
    onChange(block.terminator, terminator);
  }
  return { ...block, instrs, terminator };
}

function isSamePlace(value: Operand, place: Operand): boolean {
  return value.kind !== 'const' && place.kind !== 'const' && placeKey(value) === placeKey(place);
}
