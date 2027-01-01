import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { compile } from '../src/compiler/index';
import { Vm } from '../src/runtime/vm';
import { loadProgramTests } from './support/programTests';

const programs = loadProgramTests(fileURLToPath(new URL('programs', import.meta.url)));

function compileAndRun(source: string, optimize: boolean) {
  const { bytecode, diagnostics } = compile(source, { optimize });
  const errors = diagnostics
    .filter((diagnostic) => diagnostic.severity === 'error')
    .map(({ code, span }) => ({ code, line: span.line }));
  if (!bytecode) return { output: '', errors };

  const vm = new Vm(bytecode);
  vm.run();
  return { output: vm.output, errors };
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
