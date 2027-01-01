import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadProgramTests } from './support/programTests';
import { runOnVm } from './support/run';

const programs = loadProgramTests(fileURLToPath(new URL('programs', import.meta.url)));

// M3 adds WebAssembly here to complete the four-way check in SPEC section 11.
describe.each([
  ['with optimization', true],
  ['without optimization', false],
])('VM %s', (_name, optimize) => {
  it.each(programs)('$name', ({ source, expectedOutput, expectedErrors }) => {
    expect(runOnVm(source, optimize)).toEqual({
      output: expectedOutput,
      errors: expectedErrors,
    });
  });
});
