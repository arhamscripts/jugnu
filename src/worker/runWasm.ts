import type { WasmProgram } from '../compiler/codegen/wasm/generateWasm';
import { WasmHost } from '../runtime/wasmHost';

/** Runs a compiled program to its end. Its output and error are in `host` afterwards. */
export function runWasm({ binary }: Pick<WasmProgram, 'binary'>, host: WasmHost): void {
  const module = new WebAssembly.Module(binary);
  const { exports } = new WebAssembly.Instance(module, { host: host.imports });
  const { main, lastCall, depth } = exports;
  if (
    typeof main !== 'function' ||
    !(lastCall instanceof WebAssembly.Global) ||
    !(depth instanceof WebAssembly.Global)
  ) {
    throw new Error('Compiler bug: the module does not export what it should');
  }
  try {
    (main as () => void)();
  } catch (error) {
    host.handle(error, Number(lastCall.value), Number(depth.value));
  }
}
