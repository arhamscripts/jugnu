/** Limits on a running program (SPEC section 7.7). Tests pass smaller ones to stay fast. */
export interface Limits {
  steps: number;
  callDepth: number; // <main> does not count
  arraySlots: number; // each array uses its length plus one
  printedLines: number;
  printedUnits: number; // UTF-16 units, including the spaces and line ends
  textLength: number; // one text, in UTF-16 units
  textUnits: number; // all texts made in one run; each costs its length plus 16
}

export const DEFAULT_LIMITS: Limits = {
  steps: 50_000_000,
  callDepth: 1_000,
  arraySlots: 1_000_000,
  printedLines: 10_000,
  printedUnits: 1_000_000,
  textLength: 1_000_000,
  textUnits: 50_000_000,
};
