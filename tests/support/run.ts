import { compile } from '../../src/compiler/index';
import type { Diagnostic } from '../../src/compiler/shared/types';
import { Vm } from '../../src/runtime/vm';

export interface RunResult {
  output: string;
  errors: { code: string; line: number }[]; // compile errors, or the one runtime error
}

const codeAndLine = ({ code, span }: Diagnostic) => ({ code, line: span.line });

export function runOnVm(source: string, optimize: boolean): RunResult {
  const { bytecode, diagnostics } = compile(source, { optimize });
  const errors = diagnostics.filter(({ severity }) => severity === 'error').map(codeAndLine);
  if (!bytecode) return { output: '', errors };

  const vm = new Vm(bytecode);
  vm.run();
  return { output: vm.output, errors: vm.error ? [codeAndLine(vm.error)] : [] };
}
