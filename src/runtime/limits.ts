/** Limits on a running program (SPEC section 7.7). Tests pass smaller ones to stay fast. */
export interface Limits {
  steps: number;
}

export const DEFAULT_LIMITS: Limits = {
  steps: 50_000_000,
};
