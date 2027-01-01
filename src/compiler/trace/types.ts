import type { CompileResult } from '../index';
import type { NodeId, OptimizationStep, Span } from '../shared/types';

/** What the user picked, in whichever panel. */
export type Selection =
  | { kind: 'source'; offset: number } // a position in the code; also for a name in Symbols
  | { kind: 'token'; id: number }
  | { kind: 'node'; id: NodeId }
  | { kind: 'instr'; id: number }; // also for bytecode and WAT, whose lines carry this id

/**
 * Everything that belongs to one tree node. Each panel highlights its own part:
 *
 * - editor: `span`
 * - Tokens: `firstToken` to `lastToken`, both included
 * - Tree and Meaning: `node`
 * - IR, Optimize, bytecode, WAT and step view: `instrIds`
 */
export interface Trace {
  node: NodeId; // the smallest node that holds the selection, or everything an instruction came from
  span: Span;
  firstToken: number;
  lastToken: number;
  /**
   * IR instructions that came from the node or from anything inside it. Optimizing keeps the
   * ids, so these fit the code before and after. An id that is gone afterwards is in `removed`.
   */
  instrIds: ReadonlySet<number>;
  removed: readonly Removal[];
}

/** An instruction that the optimizer took away, and why. */
export interface Removal {
  instrId: number;
  step: OptimizationStep; // names the pass
  /** Like the code and args of a Diagnostic: the text is in the catalog, in both languages. */
  reason: string;
  args: Record<string, string>;
}

/** Returns null if nothing belongs to the selection, such as an empty line. */
export type Link = (result: CompileResult, selection: Selection) => Trace | null;
