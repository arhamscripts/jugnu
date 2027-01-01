import { describe, expect, it } from 'vitest';
import { ByteWriter } from './byteWriter';
import { encodeModule } from './encodeModule';
import { formatModule } from './formatModule';
import type { WasmInstr, WasmModule } from './module';

describe('ByteWriter', () => {
  // The expected bytes come from the WebAssembly specification and its LEB128 examples.
  it.each([
    [0, [0x00]],
    [127, [0x7f]],
    [128, [0x80, 0x01]],
    [624485, [0xe5, 0x8e, 0x26]],
  ])('writes %i as unsigned LEB128', (value, bytes) => {
    expect([...new ByteWriter().unsigned(value).bytes]).toEqual(bytes);
  });

  it.each([
    [0, [0x00]],
    [63, [0x3f]],
    [64, [0xc0, 0x00]], // needs a second byte, or bit 6 would read as a minus sign
    [-1, [0x7f]],
    [-64, [0x40]],
    [-65, [0xbf, 0x7f]],
    [-123456, [0xc0, 0xbb, 0x78]],
    [2147483647, [0xff, 0xff, 0xff, 0xff, 0x07]],
    [-2147483648, [0x80, 0x80, 0x80, 0x80, 0x78]],
  ])('writes %i as signed LEB128', (value, bytes) => {
    expect([...new ByteWriter().signed(value).bytes]).toEqual(bytes);
  });

  it('writes decimals as 8 bytes, lowest first', () => {
    expect([...new ByteWriter().float64(1).bytes]).toEqual([0, 0, 0, 0, 0, 0, 0xf0, 0x3f]);
    expect([...new ByteWriter().float64(-0).bytes]).toEqual([0, 0, 0, 0, 0, 0, 0, 0x80]);
  });

  it('can add a very large block', () => {
    const big = new ByteWriter();
    for (let i = 0; i < 300_000; i++) big.byte(1);
    expect(new ByteWriter().sized(big).bytes).toHaveLength(300_003);
  });
});

/** A module whose main function has this code, and which can print whole numbers. */
function moduleWith(code: WasmInstr[], locals: WasmModule['functions'][0]['locals'] = []): WasmModule {
  return {
    imports: [{ name: 'print', params: ['i32'], result: null }],
    memoryPages: 1,
    globals: [{ name: 'count', initial: -5 }],
    functions: [
      { name: 'double', params: [{ name: 'n', type: 'i32' }], result: 'i32', locals: [], code: [
        { op: 'local.get', local: 'n', id: null },
        { op: 'i32.const', value: 2, id: null },
        { op: 'i32.mul', id: null },
      ] },
      { name: 'start', params: [], result: null, locals, code: code.map((instr, id) => ({ ...instr, id })) },
    ],
    exports: [{ name: 'main', kind: 'function', item: 'start' }],
  };
}

/** Encodes a module that is known to be small enough. */
function encode(module: WasmModule): Uint8Array<ArrayBuffer> {
  const binary = encodeModule(module);
  if (!binary) throw new Error('The module should fit');
  return binary;
}

function run(module: WasmModule): number[] {
  const printed: number[] = [];
  const host = { print: (value: number) => printed.push(value) };
  const instance = new WebAssembly.Instance(new WebAssembly.Module(encode(module)), { host });
  (instance.exports.main as () => void)();
  return printed;
}

describe('encodeModule', () => {
  it('makes a module that the real engine accepts, and it prints 5', () => {
    const module = moduleWith([
      { op: 'i32.const', value: 2 },
      { op: 'i32.const', value: 3 },
      { op: 'i32.add' },
      { op: 'call', fn: 'host.print' },
    ]);
    expect(WebAssembly.validate(encode(module))).toBe(true);
    expect(run(module)).toEqual([5]);
  });

  it('finds functions, globals, locals and memory by name', () => {
    const code: WasmInstr[] = [
      { op: 'global.get', global: 'count' },
      { op: 'call', fn: 'double' },
      { op: 'local.set', local: 'x' },
      { op: 'i32.const', value: 16 },
      { op: 'local.get', local: 'x' },
      { op: 'i32.store', offset: 8 },
      { op: 'i32.const', value: 24 },
      { op: 'i32.load', offset: 0 },
      { op: 'call', fn: 'host.print' },
    ];
    expect(run(moduleWith(code, [{ name: 'd', type: 'f64' }, { name: 'x', type: 'i32' }]))).toEqual([-10]);
  });

  it('turns labels into the number of blocks to leave', () => {
    // Visits B1, then B0, then leaves through the outer block.
    const code: WasmInstr[] = [
      { op: 'i32.const', value: 1 },
      { op: 'local.set', local: 'next' },
      { op: 'block', label: 'done' },
      { op: 'loop', label: 'again' },
      { op: 'block', label: 'B1' },
      { op: 'block', label: 'B0' },
      { op: 'local.get', local: 'next' },
      { op: 'br_table', labels: ['B0', 'B1'] },
      { op: 'end' },
      { op: 'i32.const', value: 100 },
      { op: 'call', fn: 'host.print' },
      { op: 'br', label: 'done' },
      { op: 'end' },
      { op: 'i32.const', value: 200 },
      { op: 'call', fn: 'host.print' },
      { op: 'i32.const', value: 0 },
      { op: 'local.set', local: 'next' },
      { op: 'br', label: 'again' },
      { op: 'end' },
      { op: 'end' },
    ];
    expect(run(moduleWith(code, [{ name: 'next', type: 'i32' }]))).toEqual([200, 100]);
  });

  it('throws for a missing name, because only a compiler bug can cause it', () => {
    expect(() => encodeModule(moduleWith([{ op: 'call', fn: 'nothing' }]))).toThrow('nothing');
    expect(() => encodeModule(moduleWith([{ op: 'br', label: 'B9' }]))).toThrow('B9');
  });
});

describe('the size limits of browsers', () => {
  // The real engine must agree: it accepts a module at each limit and refuses one over it.
  // So these tests also fail if the numbers in SPEC section 7.6 are wrong.
  const withStart = (start: Partial<WasmModule['functions'][0]>): WasmModule => {
    const module = moduleWith([]);
    const [double, main] = module.functions;
    return { ...module, functions: [double, { ...main, ...start }], exports: [] };
  };
  const names = (count: number) =>
    Array.from({ length: count }, (_, i) => ({ name: `v${i}`, type: 'i32' as const }));
  const blocks = (count: number): WasmModule =>
    withStart({
      code: [
        { op: 'block', label: 'B', id: null },
        { op: 'i32.const', value: 0, id: null },
        { op: 'br_table', labels: Array.from({ length: count }, () => 'B'), id: null },
        { op: 'end', id: null },
      ],
    });
  const bytes = (count: number): WasmModule => {
    // Pushing a decimal takes 9 bytes and dropping it 1, so few instructions make a big function.
    const push = { op: 'f64.const', value: 1, id: null } as const;
    const drop = { op: 'drop', id: null } as const;
    const filler = { op: 'unreachable', id: null } as const;
    const inside = count - 2; // one byte says that there are no locals, and one ends the function
    const pairs = Array.from({ length: Math.floor(inside / 10) }, () => [push, drop]).flat();
    const rest = Array.from({ length: inside % 10 }, () => filler);
    return withStart({ code: [...pairs, ...rest] });
  };

  it.each([
    ['basic blocks', 65_521, blocks],
    ['locals', 50_000, (count: number) => withStart({ locals: names(count) })],
    ['locals with parameters', 50_000, (count: number) => {
      const all = names(count);
      return withStart({ params: all.slice(0, 10), locals: all.slice(10) });
    }],
    ['parameters', 1_000, (count: number) => withStart({ params: names(count) })],
    ['bytes', 7_654_321, bytes],
  ])('%s: %i fit in one function, and one more does not', (_name, limit, make) => {
    const fits = encodeModule(make(limit));
    expect(fits && WebAssembly.validate(fits)).toBe(true);
    expect(encodeModule(make(limit + 1))).toBeNull();
    const forced = encodeModule(make(limit + 1), { checkSize: false });
    expect(forced && WebAssembly.validate(forced)).toBe(false);
  }, 30_000); // three modules of 7 MB take a few seconds
});

describe('formatModule', () => {
  it('writes WAT, where each line knows its IR instruction', () => {
    const lines = formatModule(
      moduleWith([
        { op: 'i32.const', value: 0, note: '"Ali"' },
        { op: 'call', fn: 'host.print' },
      ]),
    );
    expect(lines.map(({ text }) => text)).toEqual([
      '(module',
      '  (import "host" "print" (func $host.print (param i32)))',
      '  (memory 1 1)',
      '  (global $count (mut i32) (i32.const -5))',
      '  (export "main" (func $start))',
      '  (func $double (param $n i32) (result i32)',
      '    local.get $n',
      '    i32.const 2',
      '    i32.mul',
      '  )',
      '  (func $start',
      '    i32.const 0 ;; "Ali"',
      '    call $host.print',
      '  )',
      ')',
    ]);
    expect(lines.filter(({ id }) => id !== null).map(({ id }) => id)).toEqual([0, 1]);
  });
});
