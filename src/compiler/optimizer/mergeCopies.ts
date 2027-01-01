import { operandsOf, placeKey } from '../ir/operands';
import type { BasicBlock, Instr, IRFunction } from '../shared/types';
import type { OnChange, Pass } from './pass';

/**
 * Writes a result straight to where it is going: `t1 = a + b; v = t1` becomes `v = a + b`.
 * Only when nothing else reads t1, because t1 no longer gets a value.
 */
export const mergeCopies: Pass = {
  name: 'copy-merging',
  run(fn, onChange) {
    const reads = countReads(fn);
    return { ...fn, blocks: fn.blocks.map((block) => mergeInBlock(block, reads, onChange)) };
  },
};

function mergeInBlock(
  block: BasicBlock,
  reads: ReadonlyMap<string, number>,
  onChange: OnChange,
): BasicBlock {
  const instrs: Instr[] = [];
  for (const instr of block.instrs) {
    const previous = instrs.at(-1);
    const merged = previous && mergePair(previous, instr, reads);
    if (!merged) {
      instrs.push(instr);
      continue;
    }
    instrs[instrs.length - 1] = merged;
    onChange(previous, merged);
    onChange(instr, null);
  }
  return { ...block, instrs };
}

function mergePair(
  first: Instr,
  second: Instr,
  reads: ReadonlyMap<string, number>,
): Instr | null {
  if (first.op === 'print' || first.op === 'store') return null;
  const temp = first.dest;
  if (temp?.kind !== 'temp' || second.op !== 'copy' || second.value.kind === 'const') return null;
  const key = placeKey(temp);
  if (placeKey(second.value) !== key || reads.get(key) !== 1) return null;
  // The origins of `first` stay in front, so a runtime error still blames the same code.
  const origins = [...new Set([...first.origins, ...second.origins])];
  return { ...first, origins, dest: second.dest };
}

function countReads(fn: IRFunction): Map<string, number> {
  const reads = new Map<string, number>();
  for (const { instrs, terminator } of fn.blocks) {
    for (const operand of [...instrs, terminator].flatMap(operandsOf)) {
      if (operand.kind === 'const') continue;
      const key = placeKey(operand);
      reads.set(key, (reads.get(key) ?? 0) + 1);
    }
  }
  return reads;
}
