import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { compile } from '../compiler/index';
import { execute, type Backend, type Job, type WorkerMessage } from './execute';
import { runProgram, type WorkerLike } from './runProgram';

function jobFor(source: string, backend: Backend): Job {
  const { bytecode, wasm } = compile(source);
  if (!bytecode || !wasm) throw new Error('The program should compile');
  return backend === 'vm'
    ? { backend, program: bytecode }
    : { backend, program: wasm.program };
}

describe.each(['vm', 'wasm'] as const)('execute on %s', (backend) => {
  function messagesFrom(source: string): WorkerMessage[] {
    const messages: WorkerMessage[] = [];
    execute(jobFor(source, backend), (message) => messages.push(message));
    return messages;
  }

  it('sends one message for a short program', () => {
    expect(messagesFrom('bolo(1);')).toEqual([{ kind: 'done', output: '1\n', error: null }]);
  });

  it('sends the output before a runtime error, and the error', () => {
    expect(messagesFrom('bolo(1);\nbolo(1 / 0);')).toMatchObject([
      { kind: 'done', output: '1\n', error: { code: 'E501', span: { line: 2 } } },
    ]);
  });

  it('reports progress without repeating output', () => {
    const messages = messagesFrom(
      'rakho i = 0;\nbolo("shuru");\njabtak (i < 1500000) {\n  i = i + 1;\n}\nbolo("khatam");',
    );
    expect(messages.length).toBeGreaterThan(1);
    expect(messages[0]).toMatchObject({ kind: 'progress', output: 'shuru\n' });
    const at = messages[0].kind === 'progress' ? messages[0].at : null;
    expect([3, 4]).toContain(at?.line);
    expect(messages.map(({ output }) => output).join('')).toBe('shuru\nkhatam\n');
    expect(messages.at(-1)).toMatchObject({ kind: 'done', error: null });
  });

  it('gives the worker only data that can be copied to another thread', () => {
    const job = jobFor('scene f(a: text[]) { bolo(a[0]); } f(["a"]);', backend);
    expect(structuredClone(job)).toEqual(job);
  });
});

describe.each(['vm', 'wasm'] as const)('runProgram on %s', (backend) => {
  const job = jobFor('bolo(1);\nbolo(2);', backend);
  const span = { start: 9, end: 17, line: 2, column: 1 };
  const handlers = { onOutput: vi.fn(), onEnd: vi.fn(), onCrash: vi.fn() };
  const postMessage = vi.fn();
  const terminate = vi.fn();
  let worker: WorkerLike & { send: (message: WorkerMessage) => void };
  let stop: () => void;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    worker = {
      postMessage,
      terminate,
      onmessage: null,
      onerror: null,
      send(data) {
        this.onmessage?.(new MessageEvent('message', { data }));
      },
    };
    stop = runProgram(job, handlers, () => worker);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('sends the program and passes on its output and end', () => {
    expect(postMessage).toHaveBeenCalledWith(job);
    worker.send({ kind: 'progress', output: '1\n', at: span });
    worker.send({ kind: 'done', output: '2\n', error: null });
    expect(handlers.onOutput.mock.calls).toEqual([['1\n'], ['2\n']]);
    expect(handlers.onEnd.mock.calls).toEqual([[null]]);
    expect(terminate).toHaveBeenCalled();
  });

  it('stops after 10 seconds with E507 where the program last was', () => {
    worker.send({ kind: 'progress', output: '1\n', at: span });
    vi.advanceTimersByTime(9_999);
    expect(handlers.onEnd).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(terminate).toHaveBeenCalled();
    expect(handlers.onEnd.mock.calls).toMatchObject([[{ code: 'E507', span }]]);
  });

  it('points at the start of the program if there was no progress', () => {
    vi.advanceTimersByTime(10_000);
    expect(handlers.onEnd.mock.calls).toMatchObject([[{ code: 'E507', span: { line: 1 } }]]);
  });

  it('calls nothing after it has been stopped or has ended', () => {
    stop();
    worker.send({ kind: 'done', output: '1\n', error: null });
    vi.advanceTimersByTime(20_000);
    expect(terminate).toHaveBeenCalled();
    expect(handlers.onOutput).not.toHaveBeenCalled();
    expect(handlers.onEnd).not.toHaveBeenCalled();
  });

  it('reports a crash of the worker', () => {
    worker.onerror?.(new Event('error') as ErrorEvent);
    expect(handlers.onCrash).toHaveBeenCalledOnce();
    expect(terminate).toHaveBeenCalled();
  });

  it('reports a crash if the worker cannot start', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const noWorker = () => {
      throw new Error('blocked');
    };
    expect(() => runProgram(job, handlers, noWorker)()).not.toThrow();
    expect(handlers.onCrash).toHaveBeenCalledOnce();
  });

  it('reports a crash if the program cannot be sent, and nothing after that', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.clearAllMocks();
    stop();
    postMessage.mockImplementationOnce(() => {
      throw new Error('cannot be copied');
    });
    runProgram(job, handlers, () => worker);
    vi.advanceTimersByTime(20_000);
    expect(handlers.onCrash).toHaveBeenCalledOnce();
    expect(handlers.onEnd).not.toHaveBeenCalled();
    expect(terminate).toHaveBeenCalled();
  });
});
