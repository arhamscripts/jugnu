import { describe, expect, it } from 'vitest';
import { textOf } from '../../../tests/support/markup';
import { compile } from '../../compiler/index';
import { ProblemsPanel } from './ProblemsPanel';

describe('Problems', () => {
  it('Problems shows the code and the Roman Urdu message', () => {
    const { diagnostics } = compile('bolo(2 + );');
    expect(textOf(<ProblemsPanel diagnostics={diagnostics} />)).toBe(
      '✕ Error E201 Line 1: Yahan koi value hona chahiye tha, lekin `)` mila.',
    );
  });

  it('Problems tells a warning apart from an error', () => {
    const { diagnostics } = compile('rakho x = 1;');
    expect(textOf(<ProblemsPanel diagnostics={diagnostics} />)).toBe(
      '⚠ Warning W401 Line 1: `x` kabhi istemal nahi hua.',
    );
  });
});
