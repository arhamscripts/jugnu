import type { BytecodeProgram } from '../compiler/codegen/vm/bytecode';
import type { Diagnostic, Span } from '../compiler/shared/types';
import { Vm } from '../runtime/vm';

/** What the worker tells the page. `output` is only the text printed since the last message. */
export type WorkerMessage =
  | { kind: 'progress'; output: string; at: Span | null } // `at` is where the program is now
  | { kind: 'done'; output: string; error: Diagnostic | null };

const STEPS_BETWEEN_MESSAGES = 1_000_000;

/**
 * Runs a program and reports as it goes. The page may stop the worker at any moment, so without
 * progress messages everything printed before that would be lost.
 */
export function execute(
  program: BytecodeProgram,
  post: (message: WorkerMessage) => void,
  stepsBetweenMessages = STEPS_BETWEEN_MESSAGES,
): void {
  const vm = new Vm(program);
  let sent = 0;
  for (;;) {
    vm.run(stepsBetweenMessages);
    const output = vm.output.slice(sent);
    sent = vm.output.length;
    if (vm.isFinished) {
      post({ kind: 'done', output, error: vm.error });
      return;
    }
    post({ kind: 'progress', output, at: vm.currentSpan });
  }
}
