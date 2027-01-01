import type { BytecodeProgram } from '../../src/compiler/codegen/vm/bytecode';
import type { WasmProgram } from '../../src/compiler/codegen/wasm/generateWasm';
import { compile } from '../../src/compiler/index';
import type { Diagnostic } from '../../src/compiler/shared/types';
import { Vm } from '../../src/runtime/vm';
import { WasmHost } from '../../src/runtime/wasmHost';
import { runWasm } from '../../src/worker/runWasm';

export interface RunResult {
  output: string;
  errors: { code: string; line: number }[]; // compile errors, or the one runtime error
}

const codeAndLine = ({ code, span }: Diagnostic) => ({ code, line: span.line });

type Backend = 'VM' | 'WebAssembly';

/** Compiles and runs a program on one of the two backends. */
export function run(source: string, backend: Backend, optimize: boolean): RunResult {
  const { bytecode, wasm, diagnostics } = compile(source, { optimize });
  const errors = diagnostics.filter(({ severity }) => severity === 'error').map(codeAndLine);
  if (!bytecode) return { output: '', errors };
  if (backend === 'WebAssembly' && !wasm) throw new Error('Too big for WebAssembly');

  const { output, error } =
    backend === 'WebAssembly' && wasm ? runInWasm(wasm.program) : runVm(bytecode);
  return { output, errors: error ? [codeAndLine(error)] : [] };
}

function runVm(bytecode: BytecodeProgram): Vm {
  const vm = new Vm(bytecode);
  vm.run();
  return vm;
}

export function runInWasm(program: WasmProgram): WasmHost {
  const host = new WasmHost(program);
  runWasm(program, host);
  return host;
}
