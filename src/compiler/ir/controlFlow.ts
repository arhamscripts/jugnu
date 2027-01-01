import type { IRFunction, Terminator } from '../shared/types';

/** The ids of the blocks that can run right after this one. */
export function successorsOf(terminator: Terminator): number[] {
  switch (terminator.op) {
    case 'jump':
      return [terminator.target];
    case 'branch':
      return [terminator.ifTrue, terminator.ifFalse];
    case 'return':
      return [];
  }
}

/** For each block id, the blocks that can run right before it. */
export function predecessorsOf(fn: IRFunction): Map<number, number[]> {
  const predecessors = new Map<number, number[]>(fn.blocks.map(({ id }) => [id, []]));
  for (const { id, terminator } of fn.blocks) {
    for (const successor of successorsOf(terminator)) predecessors.get(successor)?.push(id);
  }
  return predecessors;
}
