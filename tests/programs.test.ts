import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { compile } from '../src/compiler/index';
import type { Diagnostic } from '../src/compiler/shared/types';
import { Vm } from '../src/runtime/vm';
import { loadProgramTests } from './support/programTests';

const programs = loadProgramTests(fileURLToPath(new URL('programs', import.meta.url)));

function compileAndRun(source: string, optimize: boolean) {
  const { bytecode, diagnostics } = compile(source, { optimize });
  const codeAndLine = ({ code, span }: Diagnostic) => ({ code, line: span.line });
  const errors = diagnostics.filter(({ severity }) => severity === 'error').map(codeAndLine);
  if (!bytecode) return { output: '', errors };

  const vm = new Vm(bytecode);
  vm.run();
  return { output: vm.output, errors: vm.error ? [codeAndLine(vm.error)] : [] };
}

// M3 adds WebAssembly here to complete the four-way check in SPEC section 11.
describe.each([
  ['with optimization', true],
  ['without optimization', false],
])('VM %s', (_name, optimize) => {
  it.each(programs)('$name', ({ source, expectedOutput, expectedErrors }) => {
    expect(compileAndRun(source, optimize)).toEqual({
      output: expectedOutput,
      errors: expectedErrors,
    });
  });
});
