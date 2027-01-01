import { formatInstr } from '../ir/format';
import type { Instr, IRProgram, OptimizationStep, SymbolInfo } from '../shared/types';
import { foldConstants } from './foldConstants';

export interface OptimizeResult {
  ir: IRProgram;
  steps: OptimizationStep[];
  countBefore: number;
  countAfter: number;
}

/** Returns an improved copy of the IR and a log of every change. */
export function optimize(ir: IRProgram, symbols: readonly SymbolInfo[]): OptimizeResult {
  const steps: OptimizationStep[] = [];

  function fold(instr: Instr, functionName: string): Instr {
    const folded = foldConstants(instr);
    if (folded !== instr) {
      steps.push({
        round: 1, // one pass cannot create new work for itself, so M1 needs no second round
        pass: 'constant-folding',
        functionName,
        before: formatInstr(instr, symbols),
        after: formatInstr(folded, symbols),
        instrIds: [instr.id],
        origins: instr.origins,
      });
    }
    return folded;
  }

  const optimized: IRProgram = {
    functions: ir.functions.map((fn) => ({
      ...fn,
      blocks: fn.blocks.map((block) => ({
        ...block,
        instrs: block.instrs.map((instr) => fold(instr, fn.name)),
      })),
    })),
  };
  return {
    ir: optimized,
    steps,
    countBefore: countInstructions(ir),
    countAfter: countInstructions(optimized),
  };
}

function countInstructions(ir: IRProgram): number {
  const blocks = ir.functions.flatMap((fn) => fn.blocks);
  return blocks.reduce((total, block) => total + block.instrs.length + 1, 0);
}
