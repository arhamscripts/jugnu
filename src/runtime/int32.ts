// Jugnu's `number` arithmetic. The VM and constant folding share it, so a folded program
// cannot give a different answer from one that does the maths while running.
// `| 0` keeps the low 32 bits, which is how a 32-bit whole number wraps.

export const MIN_INT32 = -2147483648;
export const MAX_INT32 = 2147483647;

export function addInt32(left: number, right: number): number {
  return (left + right) | 0;
}

export function subInt32(left: number, right: number): number {
  return (left - right) | 0;
}

/** `left * right` can be too big for JavaScript to hold exactly, so `| 0` would come too late. */
export function mulInt32(left: number, right: number): number {
  return Math.imul(left, right);
}

/** Drops the decimal part, so -7 / 2 is -3. The caller checks for zero first. */
export function divInt32(left: number, right: number): number {
  return (left / right) | 0;
}

/** The sign follows the left side, so -7 % 2 is -1. The caller checks for zero first. */
export function modInt32(left: number, right: number): number {
  return (left % right) | 0;
}

export function negInt32(value: number): number {
  return -value | 0;
}

/** Drops the decimal part. Returns null if the result does not fit or is NaN. */
export function truncateToInt32(value: number): number | null {
  const whole = Math.trunc(value);
  return whole >= MIN_INT32 && whole <= MAX_INT32 ? whole | 0 : null;
}
