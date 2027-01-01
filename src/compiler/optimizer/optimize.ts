import { formatInstr } from '../ir/format';
import type { IRFunction, IRProgram, OptimizationStep, SymbolInfo } from '../shared/types';
import { cleanUpControlFlow } from './cleanUpControlFlow';
import { foldConstants } from './foldConstants';
import { mergeCopies } from './mergeCopies';
import type { Pass } from './pass';
import { propagateCopies } from './propagateCopies';
import { removeDeadCode } from './removeDeadCode';
import { shareSubexpressions } from './shareSubexpressions';
import { simplifyAlgebra } from './simplifyAlgebra';

const MAX_ROUNDS = 10;

/** In the order of SPEC section 7.4. */
const PASSES: readonly Pass[] = [
  foldConstants,
  simplifyAlgebra,
  propagateCopies,
  shareSubexpressions,
  mergeCopies,
  removeDeadCode,
  cleanUpControlFlow,
];

export interface OptimizeResult {
  ir: IRProgram;
  steps: OptimizationStep[];
  countBefore: number;
  countAfter: number;
}

/** Returns an improved copy of the IR and a log of every change. */
export function optimize(
  ir: IRProgram,
  symbols: readonly SymbolInfo[],
  passes: readonly Pass[] = PASSES,
): OptimizeResult {
  const steps: OptimizationStep[] = [];
  const optimized = {
    functions: ir.functions.map((fn) => optimizeFunction(fn, symbols, passes, steps)),
  };
  return {
    ir: optimized,
    steps,
    countBefore: countInstructions(ir),
    countAfter: countInstructions(optimized),
  };
}

/** Repeats all passes until a round changes nothing, because one pass can make work for another. */
function optimizeFunction(
  original: IRFunction,
  symbols: readonly SymbolInfo[],
  passes: readonly Pass[],
  steps: OptimizationStep[],
): IRFunction {
  let fn = original;
  for (let round = 1; round <= MAX_ROUNDS; round++) {
    const stepsBefore = steps.length;
    for (const pass of passes) {
      fn = pass.run(fn, (before, after) => {
        steps.push({
          round,
          pass: pass.name,
          functionName: fn.name,
          before: formatInstr(before, symbols),
          after: after && formatInstr(after, symbols),
          instrIds: [before.id],
          origins: before.origins,
        });
      });
    }
    if (steps.length === stepsBefore) break;
  }
  return fn;
}

function countInstructions(ir: IRProgram): number {
  const blocks = ir.functions.flatMap((fn) => fn.blocks);
  return blocks.reduce((total, block) => total + block.instrs.length + 1, 0);
}
