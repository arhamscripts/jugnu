/** Limits on a running program (SPEC section 7.7). Tests pass smaller ones to stay fast. */
export interface Limits {
  steps: number;
  callDepth: number; // <main> does not count
  arraySlots: number; // each array uses its length plus one
  printedLines: number;
}

export const DEFAULT_LIMITS: Limits = {
  steps: 50_000_000,
  callDepth: 1_000,
  arraySlots: 1_000_000,
  printedLines: 10_000,
};
