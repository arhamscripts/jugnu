import type { Trace } from '../../src/compiler/trace/types';

// Traces written by hand, so panels can be built before `link` is. sampleTraces.test.ts checks
// them against the real compiler.

/** The worked example of SPEC section 8. */
export const TRACED_SOURCE = `rakho x = 5;
rakho total: number = 2 * 10 + x;
bolo(total);
`;

/** Line 1. The optimizer uses the value later and removes the instruction. */
export const REMOVED_LINE: Trace = {
  node: 2,
  span: { start: 0, end: 12, line: 1, column: 1 },
  firstToken: 0,
  lastToken: 4,
  instrIds: new Set([1]),
  removed: [
    {
      instrId: 1,
      step: {
        round: 1,
        pass: 'dead-code-elimination',
        functionName: '<main>',
        before: 'x = 5',
        after: null,
        instrIds: [1],
        origins: [2, 1],
      },
      reason: 'value-used-later',
      args: { name: 'x' },
    },
  ],
};

/** Line 3. Its instruction is still there after optimizing. */
export const KEPT_LINE: Trace = {
  node: 11,
  span: { start: 47, end: 59, line: 3, column: 1 },
  firstToken: 16,
  lastToken: 20,
  instrIds: new Set([5]),
  removed: [],
};
