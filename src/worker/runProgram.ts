import type { Diagnostic, Span } from '../compiler/shared/types';
import type { Job, WorkerMessage } from './execute';

const TIME_LIMIT_MS = 10_000; // SPEC section 7.7

export interface RunHandlers {
  onOutput: (text: string) => void;
  onEnd: (error: Diagnostic | null) => void;
  onCrash: () => void; // Jugnu itself failed, which is not a Jugnu runtime error
}

/** The parts of a Worker used here, so tests can pass a fake one. */
export interface WorkerLike {
  postMessage(job: Job): void;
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
  job: Job,
  handlers: RunHandlers,
  createWorker: () => WorkerLike = startWorker,
): () => void {
  let worker: WorkerLike | null = null;
  try {
    worker = createWorker();
    worker.postMessage(job);
  } catch (error) {
    console.error(error);
    worker?.terminate();
    handlers.onCrash();
    return () => undefined;
  }
  return watch(worker, job, handlers);
}

/** Passes on what the worker sends until the program ends or its time is up. */
function watch(worker: WorkerLike, job: Job, handlers: RunHandlers): () => void {
  // Until the first progress message, the program is at its first instruction.
  let at: Span | undefined = job.program.blame.values().next().value;

  const stop = () => {
    clearTimeout(timer);
    worker.onmessage = null;
    worker.onerror = null;
    worker.terminate();
  };
  // The VM also has a step limit, but WebAssembly has only this one.
  const timer = setTimeout(() => {
    stop();
    handlers.onEnd(at ? timeLimitError(at) : null);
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
