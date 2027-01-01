import type { BytecodeProgram } from '../compiler/codegen/vm/bytecode';
import type { WasmProgram } from '../compiler/codegen/wasm/generateWasm';
import type { Diagnostic, Span } from '../compiler/shared/types';
import { Vm } from '../runtime/vm';
import { WasmHost } from '../runtime/wasmHost';
import { runWasm } from './runWasm';

/** A program for the worker to run, and the backend to run it on. */
export type Job =
  | { backend: 'vm'; program: BytecodeProgram }
  | { backend: 'wasm'; program: WasmProgram };
export type Backend = Job['backend'];

/** What the worker tells the page. `output` is only the text printed since the last message. */
export type WorkerMessage =
  | { kind: 'progress'; output: string; at: Span | null } // `at` is where the program is now
  | { kind: 'done'; output: string; error: Diagnostic | null };

const STEPS_BETWEEN_MESSAGES = 1_000_000;

/**
 * Runs a program and reports as it goes. The page may stop the worker at any moment, so without
 * progress messages everything printed before that would be lost.
 */
export function execute(job: Job, post: (message: WorkerMessage) => void): void {
  let sent = 0;
  const newPart = (output: string): string => {
    const part = output.slice(sent);
    sent = output.length;
    return part;
  };

  if (job.backend === 'vm') {
    const vm = new Vm(job.program);
    vm.run(STEPS_BETWEEN_MESSAGES);
    while (!vm.isFinished) {
      post({ kind: 'progress', output: newPart(vm.output), at: vm.currentSpan });
      vm.run(STEPS_BETWEEN_MESSAGES);
    }
    post({ kind: 'done', output: newPart(vm.output), error: vm.error });
    return;
  }

  // WebAssembly cannot be paused from here. It calls back at every checkpoint instead.
  const host: WasmHost = new WasmHost(job.program, (at) =>
    post({ kind: 'progress', output: newPart(host.output), at }),
  );
  runWasm(job.program, host);
  post({ kind: 'done', output: newPart(host.output), error: host.error });
}
