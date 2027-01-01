import type { Instr, IRFunction, Terminator } from '../shared/types';

/** Logs one change. `after` is null if the instruction was removed. */
export type OnChange = (before: Instr | Terminator, after: Instr | Terminator | null) => void;

/**
 * One kind of improvement. It returns a new function and leaves its input alone. It must log
 * every change, because the optimizer stops when a whole round logs nothing.
 */
export interface Pass {
  name: string;
  run(fn: IRFunction, onChange: OnChange): IRFunction;
}

/** A pass that looks at each instruction alone. `improve` returns the same object for no change. */
export function instructionPass(name: string, improve: (instr: Instr) => Instr): Pass {
  return {
    name,
    run: (fn, onChange) => ({
      ...fn,
      blocks: fn.blocks.map((block) => ({
        ...block,
        instrs: block.instrs.map((instr) => {
          const improved = improve(instr);
          if (improved !== instr) onChange(instr, improved);
          return improved;
        }),
      })),
    }),
  };
}
