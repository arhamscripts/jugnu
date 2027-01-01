import type { CompileResult } from '../index';
import { allNodes, childNodes } from '../parser/childNodes';
import type { AstNode, Instr, IRProgram, NodeId, Program, Terminator, Token } from '../shared/types';
import { explainRemovals } from './explainRemovals';
import type { Link, Selection } from './types';

/**
 * Finds everything that belongs to a selection. Each kind of selection first leads to a tree
 * node, and the node then leads to all the other phases. So the same item gives the same trace
 * in whichever panel it was picked.
 */
export const link: Link = (result, selection) => {
  const node = nodeOf(result, selection);
  if (!node) return null;

  const inside = new Set(allNodes(node).map(({ id }) => id));
  const comesFromNode = ({ origins }: Instr | Terminator) => origins.some((id) => inside.has(id));
  // Also look after optimizing. An instruction that took over another one's work has the
  // origins of both by then.
  const instrIds = new Set(
    [...instrsIn(result.ir), ...instrsIn(result.optimized?.ir)]
      .filter(comesFromNode)
      .map(({ id }) => id),
  );
  const { id, span, firstToken, lastToken } = node;
  const removed = explainRemovals(result, instrIds);
  return { node: id, span, firstToken, lastToken, instrIds, removed };
};

function nodeOf(result: CompileResult, selection: Selection): AstNode | undefined {
  const { program } = result.parsed;
  switch (selection.kind) {
    case 'source': {
      const token = tokenAt(result.lexed.tokens, selection.offset);
      return token && nodeAtToken(program, token.id);
    }
    case 'token':
      return nodeAtToken(program, selection.id);
    case 'node':
      return allNodes(program).find(({ id }) => id === selection.id);
    case 'instr': {
      const instr = instrsIn(result.ir).find(({ id }) => id === selection.id);
      return instr && widest(program, instr.origins);
    }
  }
}

/** The token under the cursor, or else the one that ends right before it. */
function tokenAt(tokens: readonly Token[], offset: number): Token | undefined {
  const real = tokens.filter(({ kind }) => kind !== 'eof');
  return (
    real.find(({ span }) => span.start <= offset && offset < span.end) ??
    real.find(({ span }) => span.end === offset)
  );
}

/** The smallest node with this token. A token that only the whole program has gives nothing. */
function nodeAtToken(program: Program, tokenId: number): AstNode | undefined {
  const hasToken = (node: AstNode) => node.firstToken <= tokenId && tokenId <= node.lastToken;
  const childWithToken = (node: AstNode) => childNodes(node).find(hasToken);
  let smallest = childWithToken(program);
  for (let next = smallest; next; next = childWithToken(next)) smallest = next;
  return smallest;
}

/**
 * The node that holds all the origins. Not simply the first one: that is the node blamed for a
 * runtime error, and for `a[i] = 7;` it is only `a[i]`.
 */
function widest(program: Program, origins: readonly NodeId[]): AstNode | undefined {
  const ids = new Set(origins);
  const size = ({ firstToken, lastToken }: AstNode) => lastToken - firstToken;
  let best: AstNode | undefined;
  for (const node of allNodes(program)) {
    if (ids.has(node.id) && (!best || size(node) > size(best))) best = node;
  }
  return best;
}

function instrsIn(program: IRProgram | null | undefined): (Instr | Terminator)[] {
  const blocks = (program?.functions ?? []).flatMap((fn) => fn.blocks);
  return blocks.flatMap(({ instrs, terminator }) => [...instrs, terminator]);
}
