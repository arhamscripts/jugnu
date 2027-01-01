import type { BytecodeProgram } from '../compiler/codegen/vm/bytecode';
import type { Diagnostic, Span } from '../compiler/shared/types';
import type { WorkerMessage } from './execute';

const TIME_LIMIT_MS = 10_000; // SPEC section 7.7

export interface RunHandlers {
  onOutput: (text: string) => void;
  onEnd: (error: Diagnostic | null) => void;
  onCrash: () => void; // the VM itself failed, which is not a Jugnu runtime error
}

/** The parts of a Worker used here, so tests can pass a fake one. */
export interface WorkerLike {
  postMessage(program: BytecodeProgram): void;
  terminate(): void;
  onmessage: ((event: MessageEvent<WorkerMessage>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
}

const startWorker = (): WorkerLike =>
  new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });

/**
 * Runs a program in a worker, so one that never ends cannot freeze the page.
 * Returns a function that stops it. No handler is called after the program has ended.
 */
export function runProgram(
  program: BytecodeProgram,
  handlers: RunHandlers,
  createWorker: () => WorkerLike = startWorker,
): () => void {
  let worker: WorkerLike | null = null;
  try {
    worker = createWorker();
    worker.postMessage(program);
  } catch (error) {
    console.error(error);
    worker?.terminate();
    handlers.onCrash();
    return () => undefined;
  }
  return watch(worker, program, handlers);
}

/** Passes on what the worker sends until the program ends or its time is up. */
function watch(worker: WorkerLike, program: BytecodeProgram, handlers: RunHandlers): () => void {
  let at: Span | null = program.blame.get(program.functions[0].code[0].id) ?? null;

  const stop = () => {
    clearTimeout(timer);
    worker.onmessage = null;
    worker.onerror = null;
    worker.terminate();
  };
  // The VM has its own step limit. This one catches programs whose single steps are slow.
  const timer = setTimeout(() => {
    stop();
    handlers.onEnd(at && timeLimitError(at));
  }, TIME_LIMIT_MS);

  worker.onmessage = ({ data }) => {
    if (data.output !== '') handlers.onOutput(data.output);
    if (data.kind === 'progress') {
      at = data.at ?? at;
      return;
    }
    stop();
    handlers.onEnd(data.error);
  };
  worker.onerror = () => {
    stop();
    handlers.onCrash();
  };
  return stop;
}

function timeLimitError(span: Span): Diagnostic {
  return { code: 'E507', severity: 'error', phase: 'runtime', span, args: {} };
}
