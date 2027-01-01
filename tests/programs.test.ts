import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadProgramTests } from './support/programTests';
import { run } from './support/run';

const programs = loadProgramTests(fileURLToPath(new URL('programs', import.meta.url)));

// The four-way check of SPEC section 11: all four must give the same result.
describe.each([
  ['VM', false],
  ['VM', true],
  ['WebAssembly', false],
  ['WebAssembly', true],
] as const)('%s, optimized: %s', (backend, optimize) => {
  it.each(programs)('$name', ({ source, expectedOutput, expectedErrors }) => {
    expect(run(source, backend, optimize)).toEqual({
      output: expectedOutput,
      errors: expectedErrors,
    });
  });
});
