import { destOf, operandsOf, placeKey } from '../ir/operands';
import { predecessorsOf, successorsOf } from '../ir/controlFlow';
import type { BasicBlock, IRFunction, Operand } from '../shared/types';

/**
 * Finds which variables and temps are live at the end of each block: some path from there reads
 * them before writing them. The result is keyed by block id.
 *
 * Facts travel backwards, from a read to the writes before it. A loop can send new facts back
 * to a block that is already done, so a block returns to the worklist when one after it changes.
 */
export function liveAtEnd(fn: IRFunction): Map<number, Set<string>> {
  const predecessors = predecessorsOf(fn);
  const blocks = new Map(fn.blocks.map((block) => [block.id, { block, ...readsAndWrites(block) }]));
  const liveAtStart = new Map(fn.blocks.map(({ id }) => [id, new Set<string>()]));
  const atEnd = new Map(fn.blocks.map(({ id }) => [id, new Set<string>()]));

  // pop() takes the last block first, which suits facts that travel backwards.
  const worklist = fn.blocks.map(({ id }) => id);
  const waiting = new Set(worklist);
  for (let id = worklist.pop(); id !== undefined; id = worklist.pop()) {
    waiting.delete(id);
    const entry = blocks.get(id);
    const start = liveAtStart.get(id);
    const end = atEnd.get(id);
    if (!entry || !start || !end) throw new Error(`Compiler bug: block ${id} is missing`);

    for (const successor of successorsOf(entry.block.terminator)) {
      for (const key of liveAtStart.get(successor) ?? []) end.add(key);
    }
    // The sets only ever grow, so a larger size means something new.
    const sizeBefore = start.size;
    for (const key of entry.reads) start.add(key);
    for (const key of end) if (!entry.writes.has(key)) start.add(key);
    if (start.size === sizeBefore) continue;

    for (const predecessor of predecessors.get(id) ?? []) {
      if (waiting.has(predecessor)) continue;
      waiting.add(predecessor);
      worklist.push(predecessor);
    }
  }
  return atEnd;
}

/** What a block reads before writing it, and everything it writes. */
function readsAndWrites(block: BasicBlock): { reads: Set<string>; writes: Set<string> } {
  const reads = new Set<string>();
  const writes = new Set<string>();
  const addReads = (operands: Operand[]) => {
    for (const operand of operands) {
      if (operand.kind !== 'const' && !writes.has(placeKey(operand))) reads.add(placeKey(operand));
    }
  };
  for (const instr of block.instrs) {
    addReads(operandsOf(instr));
    const dest = destOf(instr);
    if (dest) writes.add(placeKey(dest));
  }
  addReads(operandsOf(block.terminator));
  return { reads, writes };
}
