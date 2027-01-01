import { successorsOf } from '../ir/controlFlow';
import type { BasicBlock, IRFunction, Terminator } from '../shared/types';
import type { OnChange, Pass } from './pass';

/** Removes branches with a known answer, jumps to jumps, and blocks that nothing reaches. */
export const cleanUpControlFlow: Pass = {
  name: 'control-flow-cleanup',
  run(fn, onChange) {
    const blocks = new Map(fn.blocks.map((block) => [block.id, block]));
    const simplified = fn.blocks.map((block) => {
      const terminator = skipEmptyBlocks(decideBranch(block.terminator), blocks);
      if (terminator === block.terminator) return block;
      onChange(block.terminator, terminator);
      return { ...block, terminator };
    });
    return removeUnreachable({ ...fn, blocks: simplified }, onChange);
  },
};

/** `if sahi jump B1 else B2` becomes `jump B1`. */
function decideBranch(terminator: Terminator): Terminator {
  if (terminator.op !== 'branch' || terminator.cond.kind !== 'const') return terminator;
  const { id, origins, cond, ifTrue, ifFalse } = terminator;
  return { id, origins, op: 'jump', target: cond.value === true ? ifTrue : ifFalse };
}

/** Jumps straight to where a chain of empty blocks ends. */
function skipEmptyBlocks(
  terminator: Terminator,
  blocks: ReadonlyMap<number, BasicBlock>,
): Terminator {
  switch (terminator.op) {
    case 'return':
      return terminator;
    case 'jump': {
      const target = finalTarget(terminator.target, blocks);
      return target === terminator.target ? terminator : { ...terminator, target };
    }
    case 'branch': {
      const ifTrue = finalTarget(terminator.ifTrue, blocks);
      const ifFalse = finalTarget(terminator.ifFalse, blocks);
      const isSame = ifTrue === terminator.ifTrue && ifFalse === terminator.ifFalse;
      return isSame ? terminator : { ...terminator, ifTrue, ifFalse };
    }
  }
}

function finalTarget(start: number, blocks: ReadonlyMap<number, BasicBlock>): number {
  const visited = new Set<number>();
  let target = start;
  for (;;) {
    // An empty endless loop, `jabtak (sahi) { }`, leads back to itself and has no end.
    if (visited.has(target)) return start;
    visited.add(target);
    const block = blocks.get(target);
    if (!block || block.instrs.length > 0 || block.terminator.op !== 'jump') return target;
    target = block.terminator.target;
  }
}

/** Blocks keep their ids, so the same block has the same name before and after. */
function removeUnreachable(fn: IRFunction, onChange: OnChange): IRFunction {
  const blocks = new Map(fn.blocks.map((block) => [block.id, block]));
  const reachable = new Set([fn.blocks[0].id]);
  const worklist = [...reachable];
  for (let id = worklist.pop(); id !== undefined; id = worklist.pop()) {
    const block = blocks.get(id);
    if (!block) throw new Error('Compiler bug: a jump to a missing block');
    for (const successor of successorsOf(block.terminator)) {
      if (reachable.has(successor)) continue;
      reachable.add(successor);
      worklist.push(successor);
    }
  }
  const [kept, removed] = [true, false].map((isKept) =>
    fn.blocks.filter(({ id }) => reachable.has(id) === isKept),
  );
  for (const { instrs, terminator } of removed) {
    for (const instr of [...instrs, terminator]) onChange(instr, null);
  }
  return { ...fn, blocks: kept };
}
