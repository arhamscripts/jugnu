import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadProgramTests } from '../../../tests/support/programTests';
import { extractSpecExamples } from '../../../tests/support/specExamples';
import { compile } from '../../compiler/index';
import { Vm } from '../../runtime/vm';
import { move, start, type Move, type Session, type View } from './stepping';

const begin = (source: string, isOptimized = false) => start(compile(source), isOptimized);

function viewOf({ running }: Session): View {
  if (!running) throw new Error('Jugnu failed');
  return running.view;
}

/** The lines where the program stops when the user keeps pressing a button. */
function stops(source: string, kind: Move, isOptimized = false): (number | undefined)[] {
  const lines = [];
  let session = begin(source, isOptimized);
  while (!viewOf(session).isFinished) {
    lines.push(viewOf(session).span?.line);
    session = move(session, kind);
  }
  return lines;
}

describe('start', () => {
  it('is at the first instruction, before running anything', () => {
    const view = viewOf(begin('rakho x = 2 + 3;\nbolo(x);'));
    expect(view).toMatchObject({ output: '', stepCount: 0, isFinished: false, span: { line: 1 } });
    expect(view.place).toMatchObject({ position: 0, fn: { name: '<main>' } });
    expect(view.state.variables.map(({ value }) => value)).toEqual([null, null]);
  });

  it('runs the unoptimized or the optimized bytecode, whose instructions share their ids', () => {
    const codeOf = (isOptimized: boolean) =>
      viewOf(begin('rakho x = 2 + 3;\nbolo(x);', isOptimized)).place?.fn.code ?? [];
    expect(codeOf(false)).toHaveLength(9);
    expect(codeOf(true)).toHaveLength(3);
    const ids = new Set(codeOf(false).map(({ id }) => id));
    expect(codeOf(true).every(({ id }) => ids.has(id))).toBe(true);
  });
});

describe('step', () => {
  it('runs one instruction and leaves the view before it as it was', () => {
    const first = begin('bolo(2 + 3);');
    const before = viewOf(first);
    const after = viewOf(move(first, 'step'));
    expect(before.state.stack).toEqual([]);
    expect(after).toMatchObject({ stepCount: 1, state: { stack: [{ value: 2 }] } });
  });

  it('stays at the end', () => {
    let session = move(begin('bolo(1);'), 'many');
    expect(viewOf(session)).toMatchObject({ isFinished: true, output: '1\n', place: null });
    session = move(session, 'step');
    expect(viewOf(session).stepCount).toBe(3);
  });

  it('shows where a runtime error happened, and the variables at that moment', () => {
    const session = move(begin('rakho x = 0;\nbolo("a");\nbolo(1 / x);'), 'many');
    const view = viewOf(session);
    expect(view).toMatchObject({
      isFinished: true,
      output: 'a\n',
      error: { code: 'E501' },
      span: { line: 3 },
      state: { frames: ['<main>'], variables: [{ name: 'x', value: { value: 0 } }, {}] },
    });
    expect(view.place?.fn.code[view.place.position].op).toBe('DIV_I');
    expect(move(session, 'line')).toBe(session);
  });

  it('takes 1,000 steps at once, but no more', () => {
    const view = viewOf(move(begin('jabtak (sahi) { }'), 'many'));
    expect(view).toMatchObject({ stepCount: 1000, isFinished: false });
  });
});

describe('next line', () => {
  it('stops at every line that runs, and then at the end', () => {
    expect(stops('rakho x = 1;\nrakho y = x +\n  2;\nbolo(y);', 'line')).toEqual([1, 2, 4]);
  });

  it('goes into a function and back out', () => {
    const source = 'scene f(n: number) {\n  bolo(n);\n}\nf(1);\nf(2);\nbolo("x");';
    expect(stops(source, 'line')).toEqual([4, 2, 5, 2, 6]);
  });

  it('comes back to the line of the call when a function returns', () => {
    const source = 'scene f(): number {\n  yelo 1;\n}\nrakho x = f() + f();\nbolo(x);';
    expect(stops(source, 'line')).toEqual([4, 2, 4, 2, 4, 5]);
  });

  it('does not go back up to `agar` after its last line', () => {
    const source =
      'phirse (rakho i = 0; i < 2; i = i + 1) {\n  agar (i == 0) {\n    bolo("a");\n  } warna {\n    bolo("b");\n  }\n}';
    expect(stops(source, 'line')).toEqual([1, 2, 3, 1, 2, 5, 1]);
  });

  it('stops at `bas` and at `choro`', () => {
    const source =
      'phirse (rakho i = 0; i < 9; i = i + 1) {\n  agar (i == 0) {\n    choro;\n  }\n  bas;\n}\nbolo(1);';
    expect(stops(source, 'line')).toEqual([1, 2, 3, 1, 2, 5, 7]);
  });

  it('stops on each round of a loop, also in optimized code', () => {
    const source = 'rakho i = 0;\njabtak (sahi) {\n  i = i + 1;\n  bolo(i);\n}';
    let session = begin(source, true);
    for (let click = 0; click < 20; click++) session = move(session, 'line');
    expect(viewOf(session).isSameLine).toBe(false);
    expect(viewOf(session).output.split('\n').length).toBeLessThan(12);
  });

  it.each([false, true])('gives up in an endless loop on one line, optimized: %s', (isOptimized) => {
    let session = move(begin('jabtak (sahi) { }', isOptimized), 'line');
    expect(viewOf(session)).toMatchObject({
      isSameLine: true, isFinished: false, stepCount: 100_000, span: { line: 1 },
    });
    session = move(session, 'step');
    expect(viewOf(session)).toMatchObject({ isSameLine: false, stepCount: 100_001 });
  });

  it('ends with E505 for endless recursion, with all calls still open', () => {
    const session = move(begin('scene f(n: number) { f(n + 1); } f(0);'), 'line');
    const view = viewOf(session);
    expect(view.error).toMatchObject({ code: 'E505', args: { limit: '1000' } });
    expect(view.state.frames).toHaveLength(1001);
    expect(view.state.variables[0]).toMatchObject({ name: 'n', value: { value: 999 } });
  });
});

describe('a bug in Jugnu', () => {
  afterEach(() => vi.restoreAllMocks());

  it('ends the session instead of breaking the page', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const session = begin('bolo(1);');
    vi.spyOn(Vm.prototype, 'step').mockImplementation(() => {
      throw new Error('Compiler bug');
    });
    const crashed = move(session, 'step');
    expect(crashed.running).toBeNull();
    expect(log).toHaveBeenCalledOnce();
    expect(move(crashed, 'step')).toBe(crashed);
  });
});

describe('stepping gives the same result as running', () => {
  const samples = [
    ...loadProgramTests(fileURLToPath(new URL('../../../tests/programs', import.meta.url))),
    ...extractSpecExamples(
      readFileSync(new URL('../../../SPEC.md', import.meta.url), 'utf8'),
    ).map(({ line, source }) => ({ name: `SPEC line ${line}`, source })),
  ]
    .map(({ name, source }) => ({ name, result: compile(source) }))
    .filter(({ result }) => result.bytecode !== null);

  it.each(samples)('$name', ({ result }) => {
    for (const isOptimized of [false, true]) {
      const vm = start(result, isOptimized).running?.vm;
      if (!vm) throw new Error('Jugnu failed');
      vm.run();
      const expected = { output: vm.output, error: vm.error, stepCount: vm.stepCount };
      for (const kind of ['step', 'line'] as const) {
        let session = start(result, isOptimized);
        while (!viewOf(session).isFinished) session = move(session, kind);
        const { output, error, stepCount } = viewOf(session);
        expect({ output, error, stepCount }).toEqual(expected);
      }
    }
  });
});
