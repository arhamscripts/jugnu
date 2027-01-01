import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compile } from '../src/compiler/index';
import { Vm } from '../src/runtime/vm';
import { extractSpecExamples } from './support/specExamples';

// M2 is done when every sample in SPEC.md works on the VM.
const spec = readFileSync(new URL('../SPEC.md', import.meta.url), 'utf8');

describe.each([true, false])('SPEC samples, optimize: %s', (optimize) => {
  it.each(extractSpecExamples(spec))('line $line', ({ source, expectedOutput }) => {
    const { bytecode, diagnostics } = compile(source, { optimize });
    expect(diagnostics).toEqual([]);
    if (!bytecode) throw new Error('The sample should compile');
    const vm = new Vm(bytecode);
    vm.run();
    expect(vm.error).toBeNull();
    expect(vm.output).toBe(expectedOutput);
  });
});
