/** Limits on a running program (SPEC section 7.7). Tests pass smaller ones to stay fast. */
export interface Limits {
  steps: number;
  callDepth: number; // <main> does not count
}

export const DEFAULT_LIMITS: Limits = {
  steps: 50_000_000,
  callDepth: 1_000,
};
