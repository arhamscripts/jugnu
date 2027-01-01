// Jugnu's `number` arithmetic. The VM and constant folding share it, so a folded program
// cannot give a different answer from one that does the maths while running.

/** `| 0` keeps the low 32 bits, which is how a 32-bit whole number wraps. */
export function addInt32(left: number, right: number): number {
  return (left + right) | 0;
}
