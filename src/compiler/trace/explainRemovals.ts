import type { CompileResult } from '../index';
import { liveVariables } from '../ir/liveness';
import { destOf, operandsOf, placeKey } from '../ir/operands';
import type { Instr, IRProgram, OptimizationStep, SymbolInfo } from '../shared/types';
import type { Removal } from './types';

type Reason = Pick<Removal, 'reason' | 'args'>;

/** The instructions among these that the optimizer removed, each with the pass and the reason. */
export function explainRemovals(
  { ir, optimized, semantic }: CompileResult,
  instrIds: ReadonlySet<number>,
): Removal[] {
  if (!ir || !optimized || !semantic) return [];

  const history = new Map<number, OptimizationStep[]>(); // the changes to each instruction
  const mergedInto = new Map<number, number>(); // see resultOf
  optimized.steps.forEach((step, index) => {
    const [id] = step.instrIds;
    if (!instrIds.has(id)) return;
    history.set(id, [...(history.get(id) ?? []), step]);
    if (step.pass === 'copy-merging' && step.after !== null) {
      mergedInto.set(id, optimized.steps[index + 1].instrIds[0]);
    }
  });
  const removals = [...history].flatMap(([instrId, steps]) => {
    const step = steps.at(-1);
    return step?.after === null ? [{ instrId, step, steps }] : [];
  });
  if (removals.length === 0) return [];

  const results = resultsIn(ir);
  /**
   * Where an instruction's result ended up. Merging `t1 = a + b; x = t1` into `x = a + b` keeps
   * the first instruction, but from then on its result is x. The pass logs the copy it removed
   * right after the instruction it kept.
   */
  const resultOf = (id: number) => results.get(mergedInto.get(id) ?? id);
  return removals.map(({ instrId, step, steps }) => ({
    instrId,
    step,
    ...explain(step, steps, resultOf(instrId), semantic.symbols),
  }));
}

/** A variable or temp that an instruction writes, and if anything reads that value later. */
interface Result {
  name: string;
  isUsed: boolean;
}

function explain(
  { pass, before }: OptimizationStep,
  steps: readonly OptimizationStep[],
  result: Result | undefined,
  symbols: readonly SymbolInfo[],
): Reason {
  if (pass === 'control-flow-cleanup') {
    // A jump can also go because the jumps to it now lead straight to its target.
    return { reason: before.startsWith('jump ') ? 'jump-not-needed' : 'never-runs', args: {} };
  }
  if (!result) throw new Error(`Compiler bug: no reason for removing "${before}"`);
  const { name, isUsed } = result;
  if (pass === 'copy-merging') return { reason: 'written-directly', args: { name } };

  // What is left is dead code. What happened to it earlier says why it was no longer needed.
  const hadPass = (wanted: string) => steps.some((step) => step.pass === wanted);
  // `a = a` can also be two variables with one name, and then it is an ordinary copy.
  const isOneVariable = symbols.filter((symbol) => symbol.name === name).length === 1;
  if (before === `${name} = ${name}` && isOneVariable) {
    return { reason: 'already-there', args: { name } };
  }
  if (!isUsed) return { reason: 'value-never-used', args: { name } };
  if (hadPass('common-subexpressions')) return { reason: 'computed-before', args: {} };
  if (hadPass('constant-folding')) return { reason: 'known-early', args: {} };
  return { reason: 'value-used-later', args: { name } };
}

/**
 * The result of each instruction before optimizing. Afterwards it is too late to ask if a value
 * was used, because nothing reads a dead instruction.
 */
function resultsIn(ir: IRProgram): Map<number, Result> {
  const results = new Map<number, Result>();
  for (const fn of ir.functions) {
    const { atEnd } = liveVariables(fn);
    for (const { id: blockId, instrs, terminator } of fn.blocks) {
      const live = new Set(atEnd.get(blockId));
      const addReads = (instr: Parameters<typeof operandsOf>[0]) => {
        for (const operand of operandsOf(instr)) {
          if (operand.kind !== 'const') live.add(placeKey(operand));
        }
      };
      addReads(terminator);
      for (const instr of instrs.toReversed()) {
        const result = resultOfInstr(instr, live);
        if (result) results.set(instr.id, result);
        addReads(instr);
      }
    }
  }
  return results;
}

/** Also takes the written place out of `live`, since its older value is not read after this. */
function resultOfInstr(instr: Instr, live: Set<string>): Result | null {
  const dest = destOf(instr);
  if (!dest) return null;
  const isUsed = live.delete(placeKey(dest));
  return { name: dest.kind === 'var' ? dest.name : `t${dest.id}`, isUsed };
}
