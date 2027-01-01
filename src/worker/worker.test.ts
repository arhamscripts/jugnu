import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bytecodeFor } from '../../tests/support/phases';
import { execute, type WorkerMessage } from './execute';
import { runProgram, type WorkerLike } from './runProgram';

describe('execute', () => {
  function messagesFrom(source: string, stepsBetweenMessages?: number): WorkerMessage[] {
    const messages: WorkerMessage[] = [];
    execute(bytecodeFor(source), (message) => messages.push(message), stepsBetweenMessages);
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
    const messages = messagesFrom('bolo(1);\nbolo(2);\nbolo(3);', 2);
    expect(messages.slice(0, -1).every((message) => message.kind === 'progress')).toBe(true);
    expect(messages[0]).toMatchObject({ output: '1\n', at: { line: 2 } });
    expect(messages.map((message) => message.output).join('')).toBe('1\n2\n3\n');
    expect(messages.at(-1)).toMatchObject({ kind: 'done', error: null });
  });

  it('gives the worker only data that can be copied to another thread', () => {
    const program = bytecodeFor('scene f(a: number[]) { bolo(a[0]); } f([1]);');
    expect(structuredClone(program)).toEqual(program);
  });
});

describe('runProgram', () => {
  const program = bytecodeFor('bolo(1);\nbolo(2);');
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
    stop = runProgram(program, handlers, () => worker);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('sends the program and passes on its output and end', () => {
    expect(postMessage).toHaveBeenCalledWith(program);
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
    expect(() => runProgram(program, handlers, noWorker)()).not.toThrow();
    expect(handlers.onCrash).toHaveBeenCalledOnce();
  });

  it('reports a crash if the program cannot be sent, and nothing after that', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.clearAllMocks();
    stop();
    postMessage.mockImplementationOnce(() => {
      throw new Error('cannot be copied');
    });
    runProgram(program, handlers, () => worker);
    vi.advanceTimersByTime(20_000);
    expect(handlers.onCrash).toHaveBeenCalledOnce();
    expect(handlers.onEnd).not.toHaveBeenCalled();
    expect(terminate).toHaveBeenCalled();
  });
});
