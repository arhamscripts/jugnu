import { afterEach, describe, expect, it, vi } from 'vitest';
import { compileSafely } from './compileSafely';

afterEach(() => vi.restoreAllMocks());

describe('compileSafely', () => {
  it('returns the normal result, including for a program with mistakes', () => {
    expect(compileSafely('bolo(1);')?.bytecode).not.toBeNull();
    expect(compileSafely('bolo(;')?.diagnostics).toMatchObject([{ code: 'E201' }]);
  });

  it('returns null if a phase throws, and logs the reason for the developers', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const error = new Error('Compiler bug: example');
    const broken = () => {
      throw error;
    };
    expect(compileSafely('bolo(1);', broken)).toBeNull();
    expect(log).toHaveBeenCalledWith(error);
  });
});
