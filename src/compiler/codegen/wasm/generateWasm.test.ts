import { describe, expect, it } from 'vitest';
import { run, runInWasm } from '../../../../tests/support/run';
import { Vm } from '../../../runtime/vm';
import { WasmHost } from '../../../runtime/wasmHost';
import { runWasm } from '../../../worker/runWasm';
import { formatDiagnostic } from '../../diagnostics/catalog';
import { compile, type CompileResult } from '../../index';

function compiled(source: string): CompileResult & { wasm: NonNullable<CompileResult['wasm']> } {
  const result = compile(source, { optimize: false });
  if (!result.wasm) throw new Error('The program should compile');
  return { ...result, wasm: result.wasm };
}
const watOf = (source: string) => compiled(source).wasm.wat.map(({ text }) => text.trim());
const resultOf = (source: string) => run(source, 'WebAssembly', false);

describe('generateWasm', () => {
  it('writes bolo(2 + 3) with only what it needs', () => {
    const wat = watOf('bolo(2 + 3);');
    const start = wat.indexOf('(func $<main>');
    expect(wat.slice(start, -1)).toEqual([
      '(func $<main>',
      '(local $i32.1 i32)',
      'i32.const 2', 'i32.const 3', 'i32.add', 'local.set $i32.1',
      'local.get $i32.1', 'call $host.printNumber',
      expect.stringMatching(/^i32.const \d+ ;; node$/), 'call $host.printEnd',
      'return',
      ')',
    ]);
    expect(wat.filter((line) => line.startsWith('(import'))).toHaveLength(2);
  });

  it('gives every generated line the id of its IR instruction', () => {
    const { wasm, ir } = compiled('rakho x = 1; jabtak (x < 3) { x = x + 1; }');
    const blocks = ir?.functions[0].blocks ?? [];
    const ids = blocks.flatMap(({ instrs, terminator }) => [...instrs, terminator]);
    const used = new Set(wasm.wat.map(({ id }) => id).filter((id) => id !== null));
    expect(used).toEqual(new Set(ids.map(({ id }) => id)));
  });

  it('allows any function name, also ones that we use ourselves', () => {
    const names = ['main', 'trap', 'tick', 'host', 'lastCall', 'divide'];
    const functions = names.map((name) => `scene ${name}(): number { yelo ${name.length}; }`);
    const calls = `bolo(${names.map((name) => `${name}()`).join(', ')});`;
    expect(resultOf(`${functions.join('\n')}\n${calls}`).output).toBe('4 4 4 4 8 6\n');
  });

  it('tells apart variables with the same name', () => {
    expect(resultOf('rakho x = 1; { rakho x = 2.5; bolo(x); } bolo(x);').output).toBe('2.5\n1\n');
  });

  it('keeps looping when the optimizer leaves one block that jumps to itself', () => {
    const program = compile('jabtak (sahi) { }').wasm?.program;
    if (!program) throw new Error('The program should compile');
    const host = new WasmHost(program, () => {
      throw new Error('reached a checkpoint');
    });
    expect(() => runWasm(program, host)).toThrow('reached a checkpoint');
  });
});

describe('maths at the edges', () => {
  it.each([
    ['(0 - 2147483647 - 1) / -1', '-2147483648'],
    ['(0 - 2147483647 - 1) % -1', '0'],
    ['-7 / 2', '-3'],
    ['-7 % 2', '-1'],
    ['2147483647 * 2147483647', '1'],
    ['number(2147483647.9)', '2147483647'],
    ['number(-2147483648.9)', '-2147483648'],
    ['0.0 / 0.0', 'NaN'],
    ['0.0 / 0.0 == 0.0 / 0.0', 'galat'],
    ['-1.0 / 0.0', '-Infinity'],
    ['1.0 / -0.0', '-Infinity'],
    ['-0.0', '0.0'],
  ])('%s is %s on both backends', (source, expected) => {
    for (const backend of ['VM', 'WebAssembly'] as const) {
      expect(run(`bolo(${source});`, backend, false).output).toBe(`${expected}\n`);
    }
  });

  it.each(['2147483648.0', '-2147483649.0', '0.0 / 0.0', '1.0 / 0.0'])(
    'number(%s) is E504 with the same message on both backends',
    (source) => {
      const { bytecode, wasm } = compiled(`bolo(number(${source}));`);
      expect(bytecode).not.toBeNull();
      const { error } = runInWasm(wasm.program);
      expect(error).toMatchObject({ code: 'E504', span: { line: 1, column: 6 } });
      expect(run(`bolo(number(${source}));`, 'VM', false).errors[0].code).toBe('E504');
    },
  );

  it('puts the details of an error in its message', () => {
    const argsOf = (source: string) => runInWasm(compiled(source).wasm.program).error?.args;
    expect(argsOf('rakho a = [1, 2]; bolo(a[0 - 3]);')).toEqual({ index: '-3', length: '2' });
    expect(argsOf('rakho a = bharo(0 - 4, 1);')).toEqual({ size: '-4' });
    expect(argsOf('bolo(number(3000000000.5));')).toEqual({ value: '3000000000.5' });
  });
});

describe('the call stack of the browser', () => {
  // Without sharing locals, 1,000 calls of this function do not fit.
  const longFunction = (lines: number) =>
    `scene f(n: number): decimal {\n  rakho s = 0.0;\n${'  s = s * 0.5 + decimal(n) / 3.0;\n'.repeat(lines)}  agar (n == 1) { yelo s; }\n  yelo s + f(n - 1);\n}\nbolo(f(1000) > 0.0);`;

  it('holds 1,000 calls of a long function, because temps share locals', () => {
    expect(watOf(longFunction(60)).filter((line) => line.startsWith('(local $f64.')).length).toBeLessThan(4);
    expect(resultOf(longFunction(60))).toEqual({ output: 'sahi\n', errors: [] });
  });

  it('reports E505 if a function has too many variables to fit', () => {
    const names = Array.from({ length: 400 }, (_, i) => `v${i}`);
    const source = [
      'scene f(n: number): decimal {',
      ...names.map((name, i) => `rakho ${name} = decimal(n + ${i});`),
      'agar (n == 1) { yelo 0.0; }',
      `yelo f(n - 1) + ${names.slice(0, 190).join(' + ')};`,
      '}',
      'bolo("shuru");',
      'bolo(f(1000));',
    ].join('\n');
    const uses = names.map((name) => `${name} = ${name} + 1.0;`).join(' ');
    const allLive = source.replace('yelo f(n - 1)', `rakho r = f(n - 1); ${uses} yelo r`);
    expect(run(allLive, 'VM', false).errors).toEqual([]);
    expect(resultOf(allLive)).toEqual({ output: 'shuru\n', errors: [{ code: 'E505', line: 403 }] });

    // The message names the real depth, which is less than our limit, and suggests the VM.
    const { error } = runInWasm(compiled(allLive).wasm.program);
    if (!error) throw new Error('The program should fail');
    expect(Object.keys(error.args)).toEqual(['depth']);
    const depth = Number(error.args.depth);
    expect(Number.isInteger(depth) && depth >= 1 && depth <= 999).toBe(true);
    for (const language of ['ur', 'en'] as const) {
      const text = formatDiagnostic(error, language);
      expect(text).toContain(`\`${depth}\``);
      expect(text).toContain('VM');
    }
  });

  it('keeps the limit in the usual E505, as on the VM', () => {
    const { bytecode, wasm } = compiled('scene f() { f(); }\nf();');
    if (!bytecode) throw new Error('The program should compile');
    const vm = new Vm(bytecode);
    vm.run();
    expect(vm.error).toMatchObject({ code: 'E505', args: { limit: '1000' } });
    expect(runInWasm(wasm.program).error).toEqual(vm.error);
  });
});

describe('checkpoints', () => {
  /** Where the program was at the first checkpoint, and what it had printed. */
  function firstCheckpoint(source: string): { line: number; output: string } {
    const { program } = compiled(source).wasm;
    let line = 0;
    const stop = new Error('stop');
    const host: WasmHost = new WasmHost(program, (at) => {
      line = at.line;
      throw stop;
    });
    expect(() => runWasm(program, host)).toThrow(stop);
    return { line, output: host.output };
  }

  it('reaches one in an endless loop, and knows the line', () => {
    const source = 'bolo("shuru");\nrakho i = 0;\njabtak (sahi) {\n  i = i + 1;\n}';
    expect(firstCheckpoint(source)).toEqual({ line: 3, output: 'shuru\n' });
  });

  it('reaches one without any loop, when functions double the work', () => {
    const functions = Array.from({ length: 40 }, (_, i) =>
      i === 0 ? 'scene f0() { }' : `scene f${i}() { f${i - 1}(); f${i - 1}(); }`,
    );
    expect(firstCheckpoint(`${functions.join('\n')}\nf39();`).line).toBeGreaterThan(0);
  });
});

it('runs a program with thousands of basic blocks', () => {
  const source = `rakho x = 1;\n${'agar (x > 0) { x = x + 1; }\n'.repeat(5000)}bolo(x);`;
  expect(resultOf(source)).toEqual({ output: '5001\n', errors: [] });
});
