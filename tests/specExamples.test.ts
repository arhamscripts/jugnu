import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compile } from '../src/compiler/index';
import { run } from './support/run';
import { extractSpecExamples } from './support/specExamples';

// Every sample in SPEC.md must work, as part of the four-way check.
const spec = readFileSync(new URL('../SPEC.md', import.meta.url), 'utf8');

describe.each([
  ['VM', false],
  ['VM', true],
  ['WebAssembly', false],
  ['WebAssembly', true],
] as const)('SPEC samples on %s, optimized: %s', (backend, optimize) => {
  it.each(extractSpecExamples(spec))('line $line', ({ source, expectedOutput }) => {
    expect(compile(source, { optimize }).diagnostics).toEqual([]);
    expect(run(source, backend, optimize)).toEqual({ output: expectedOutput, errors: [] });
  });
});
