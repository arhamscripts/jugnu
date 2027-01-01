import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadProgramTests } from '../../../tests/support/programTests';
import { randomProgram } from '../../../tests/support/randomProgram';
import { KEPT_LINE, REMOVED_LINE, TRACED_SOURCE } from '../../../tests/support/sampleTraces';
import { extractSpecExamples } from '../../../tests/support/specExamples';
import { formatRemoval } from '../diagnostics/catalog';
import { compile } from '../index';
import { allNodes } from '../parser/childNodes';
import type { IRProgram } from '../shared/types';
import { Vm } from '../../runtime/vm';
import { link } from './link';
import type { Trace } from './types';

/** Traces the first place where `text` appears in the code. */
function traceAt(source: string, text: string, result = compile(source)): Trace | null {
  return link(result, { kind: 'source', offset: source.indexOf(text) });
}
const textOfTrace = (source: string, trace: Trace | null) =>
  trace && source.slice(trace.span.start, trace.span.end);

const instrsIn = (program: IRProgram | undefined | null) =>
  (program?.functions ?? []).flatMap(({ blocks }) =>
    blocks.flatMap(({ instrs, terminator }) => [...instrs, terminator]),
  );

describe('link', () => {
  const result = compile(TRACED_SOURCE);

  it.each([
    ['REMOVED_LINE', REMOVED_LINE],
    ['KEPT_LINE', KEPT_LINE],
  ])('gives %s, whichever panel the user picks it in', (_name, expected) => {
    const [instr] = expected.instrIds;
    expect(link(result, { kind: 'source', offset: expected.span.start })).toEqual(expected);
    expect(link(result, { kind: 'token', id: expected.firstToken })).toEqual(expected);
    expect(link(result, { kind: 'node', id: expected.node })).toEqual(expected);
    expect(link(result, { kind: 'instr', id: instr })).toEqual(expected);
  });

  it('finds the smallest node, with only its own instructions', () => {
    const trace = traceAt(TRACED_SOURCE, '* 10');
    expect(textOfTrace(TRACED_SOURCE, trace)).toBe('2 * 10');
    expect(trace?.instrIds).toEqual(new Set([2]));
    // A literal has no instruction of its own, so it leads to the one that uses it.
    const literal = traceAt(TRACED_SOURCE, '10');
    expect(textOfTrace(TRACED_SOURCE, literal)).toBe('10');
    expect(literal?.instrIds).toEqual(new Set([2]));
  });

  it('counts a cursor right after a word as on that word', () => {
    const source = 'bolo(12);';
    const at = (offset: number) =>
      textOfTrace(source, link(compile(source), { kind: 'source', offset }));
    expect([5, 6, 9].map(at)).toEqual(['12', '12', 'bolo(12);']);
    expect(at(7)).toBe('bolo(12);'); // on the bracket, which starts here
  });

  it('gives null where there is no code', () => {
    const source = 'bolo(1);\n\n// bolo\n   bolo(2);\n';
    const compiled = compile(source);
    const emptyLine = source.indexOf('\n\n') + 1;
    const comment = source.indexOf('// bolo') + 4;
    const indent = source.indexOf('   ') + 1;
    const places = [emptyLine, comment, indent, source.length];
    for (const offset of places) expect(link(compiled, { kind: 'source', offset })).toBeNull();
    const eof = compiled.lexed.tokens.length - 1;
    expect(link(compiled, { kind: 'token', id: eof })).toBeNull();
    expect(link(compiled, { kind: 'node', id: 9999 })).toBeNull();
    expect(link(compiled, { kind: 'instr', id: 9999 })).toBeNull();
  });

  it('leads from an instruction to the whole statement, not only to the node that is blamed', () => {
    const source = 'rakho a = [1, 2];\na[0] = 7;\nbolo(a[0]);';
    const compiled = compile(source);
    const store = instrsIn(compiled.ir).find(({ op }) => op === 'store');
    const trace = link(compiled, { kind: 'instr', id: store?.id ?? 0 });
    expect(textOfTrace(source, trace)).toBe('a[0] = 7;');
  });

  it('still links code, tokens and tree when errors stopped the later phases', () => {
    const source = 'bolo(x);\nbolo(2 + 3);';
    const trace = traceAt(source, '2 + 3', compile(source));
    expect(textOfTrace(source, trace)).toBe('2');
    expect(trace).toMatchObject({ firstToken: 7, lastToken: 7, removed: [] });
    expect(trace?.instrIds.size).toBe(0);
  });

  it('has nothing removed when the optimizer did not run', () => {
    const trace = traceAt(TRACED_SOURCE, 'rakho x', compile(TRACED_SOURCE, { optimize: false }));
    expect(trace?.instrIds).toEqual(new Set([1]));
    expect(trace?.removed).toEqual([]);
  });

  it('includes an instruction that took over the work of another one', () => {
    // Optimizing merges `t1 = a * a; x = t1` into `x = a * a`. Before that, the name x on the
    // left belonged only to the copy, which is gone now.
    const source =
      'scene f(a: number, x: number) {\n  x = a * a;\n  agar (a > 1) { bolo(x); }\n}\nf(3, 4);';
    const compiled = compile(source);
    const trace = traceAt(source, 'x = a', compiled);
    expect(textOfTrace(source, trace)).toBe('x');
    const left = instrsIn(compiled.optimized?.ir).filter(({ id }) => trace?.instrIds.has(id));
    expect(left).toMatchObject([{ op: 'binary', dest: { name: 'x' } }]);
    expect(trace?.removed.map(({ reason }) => reason)).toEqual(['written-directly']);
  });
});

describe('why an instruction was removed', () => {
  /** What the optimizer removed from the code at `text`, as `instruction: reason args`. */
  function removedAt(source: string, text: string): string[] {
    return (traceAt(source, text)?.removed ?? []).map(
      ({ step, reason, args }) => `${step.before}: ${[reason, ...Object.values(args)].join(' ')}`,
    );
  }
  const inFunction = (body: string) => `scene f(a: number, b: number) {\n${body}\n}\nf(3, 4);`;

  it('the value was used later', () => {
    expect(removedAt('rakho x = 5;\nbolo(x);', 'rakho')).toEqual(['x = 5: value-used-later x']);
  });

  it('the value was never used, also if it is overwritten first', () => {
    expect(removedAt('rakho x = 5;', 'rakho')).toEqual(['x = 5: value-never-used x']);
    expect(removedAt('rakho x = 5;\nx = 6;\nbolo(x);', 'rakho')).toEqual([
      'x = 5: value-never-used x',
    ]);
  });

  it('follows a result into the variable it was merged into', () => {
    expect(removedAt(inFunction('  rakho x = a + b;'), 'rakho x')).toEqual([
      'x = a + b: value-never-used x',
      'x = t1: written-directly x',
    ]);
  });

  it('the answer was known while compiling', () => {
    expect(removedAt('bolo(2 * 10);', '* 10')).toEqual(['t1 = 20: known-early']);
  });

  it('the same thing had been computed before', () => {
    const source = inFunction('  bolo(a * b);\n  bolo(a * b + 1);');
    const second = source.lastIndexOf('a * b') + 2;
    const trace = link(compile(source), { kind: 'source', offset: second });
    expect(trace?.removed.map(({ reason }) => reason)).toEqual(['computed-before']);
  });

  it('the variable already had the value', () => {
    const source = inFunction('  a = a + 0;\n  bolo(a);');
    expect(removedAt(source, 'a = a + 0')).toContain('a = a: already-there a');
  });

  it('does not say that for two variables that share a name', () => {
    const source = inFunction('  { rakho c = a; { rakho a = c; bolo(a); } }');
    expect(removedAt(source, 'rakho a').join()).not.toContain('already-there');
  });

  it('reading a variable to give it its own value does not count as using the new value', () => {
    // The second `a` rules out "already there", because the names alone could mean two variables.
    const source = 'scene f(a: number) {\n  a = a;\n}\nscene g(a: number) { bolo(a); }\nf(1);';
    expect(removedAt(source, '= a;')).toEqual(['a = a: value-never-used a']);
  });

  it('the line can never run, and the jumps around it are not needed', () => {
    const source = 'agar (1 > 2) {\n  bolo(7);\n}\nbolo(8);';
    expect(removedAt(source, 'bolo(7)')).toEqual(['print 7: never-runs']);
    expect(removedAt(source, 'agar')).toContain('jump B2: jump-not-needed');
  });
});

it('formatRemoval explains the removal in both languages, as SPEC section 8 shows it', () => {
  const [removal] = REMOVED_LINE.removed;
  expect(formatRemoval(removal, 'ur')).toBe(
    '`x` ki value aage use ho gayi, is liye ye line hata di gayi.',
  );
  expect(formatRemoval(removal, 'en')).toBe(
    'The value of `x` was used later on, so this line was removed.',
  );
  expect(() => formatRemoval({ ...removal, reason: 'because' }, 'en')).toThrow('because');
});

describe('on whole programs', () => {
  const programs = loadProgramTests(
    fileURLToPath(new URL('../../../tests/programs', import.meta.url)),
  ).map(({ source }) => source);
  const spec = readFileSync(new URL('../../../SPEC.md', import.meta.url), 'utf8');
  const samples = extractSpecExamples(spec).map(({ source }) => source);
  const random = Array.from({ length: 60 }, (_, seed) => randomProgram(seed));

  /** Every trace in a program that is wrong. Empty means that all is well. */
  function problemsIn(source: string): string[] {
    const result = compile(source);
    const ids = new Set(instrsIn(result.ir).map(({ id }) => id));
    const kept = new Set(instrsIn(result.optimized?.ir).map(({ id }) => id));
    const problems: string[] = [];
    const must = (isTrue: boolean, problem: string) => {
      if (!isTrue) problems.push(problem);
    };

    const nodes = allNodes(result.parsed.program);
    for (const { id, kind } of nodes) {
      const trace = link(result, { kind: 'node', id });
      must(trace?.node === id, `${kind} ${id} leads to another node`);
      if (!trace) continue;
      const removed = new Set(trace.removed.map(({ instrId }) => instrId));
      must(removed.size === trace.removed.length, `${kind} ${id} has a removal twice`);
      for (const instrId of trace.instrIds) {
        must(ids.has(instrId), `${kind} ${id} has unknown instruction ${instrId}`);
        const isGone = result.optimized !== null && !kept.has(instrId);
        must(removed.has(instrId) === isGone, `${kind} ${id} is wrong about ${instrId}`);
      }
      for (const removal of trace.removed) {
        must(trace.instrIds.has(removal.instrId), `${kind} ${id} has a removal of something else`);
        must(removal.step.after === null, `${kind} ${id} names a step that removed nothing`);
        must(
          formatRemoval(removal, 'ur') !== formatRemoval(removal, 'en'),
          `${removal.reason} is not translated`,
        );
      }
    }
    for (const id of ids) {
      const trace = link(result, { kind: 'instr', id });
      must(trace?.instrIds.has(id) ?? false, `instruction ${id} does not find itself`);
    }
    for (const { id, span } of result.lexed.tokens) {
      const trace = link(result, { kind: 'token', id });
      const fromSource = link(result, { kind: 'source', offset: span.start });
      must(trace?.node === fromSource?.node, `token ${id} and its position differ`);
      must(!trace || (trace.firstToken <= id && id <= trace.lastToken), `token ${id} is outside`);
    }
    return problems;
  }

  it.each([
    ['program tests', programs],
    ['SPEC samples', samples],
    ['random programs', random.slice(0, 15)], // tracing everything in one takes a while
  ])('every token, node and instruction of the %s can be traced', (_name, sources) => {
    for (const source of sources) expect(problemsIn(source), source).toEqual([]);
  }, 30_000);

  it('what "never-runs" says is true: no such instruction runs without the optimizer', () => {
    let count = 0;
    for (const source of [...programs, ...samples, ...random]) {
      const result = compile(source);
      const plain = compile(source, { optimize: false });
      if (!plain.bytecode) continue;
      const ran = new Set<number>();
      const vm = new Vm(plain.bytecode);
      // Enough to get through every program that ends, without waiting for those that do not.
      for (let step = 0; step < 20_000 && !vm.isFinished; step++) {
        const { current } = vm.step();
        if (current) ran.add(current.id);
      }
      const all = link(result, { kind: 'node', id: result.parsed.program.id });
      for (const { instrId, reason, step } of all?.removed ?? []) {
        if (reason !== 'never-runs') continue;
        count++;
        expect(ran.has(instrId), `${step.before} in\n${source}`).toBe(false);
      }
    }
    expect(count).toBeGreaterThan(20); // or else this checks nothing
  }, 30_000);
});
