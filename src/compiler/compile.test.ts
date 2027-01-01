import { describe, expect, it } from 'vitest';
import { run } from '../../tests/support/run';
import { compile } from './index';

const opcodes = (result: ReturnType<typeof compile>) =>
  result.bytecode?.functions[0].code.map((instr) => instr.op);

describe('compile', () => {
  it('fills in every phase for a correct program', () => {
    const result = compile('bolo(2 + 3);');
    expect(result.diagnostics).toEqual([]);
    expect(result.lexed.tokens).toHaveLength(8);
    expect(result.parsed.program.items).toHaveLength(1);
    expect(result.semantic?.types.size).toBe(3);
    expect(result.ir?.functions).toHaveLength(1);
    expect(result.optimized?.steps.map(({ pass }) => pass)).toEqual([
      'constant-folding',
      'copy-propagation',
      'dead-code-elimination',
    ]);
    expect(opcodes(result)).not.toContain('ADD_I');
  });

  it('leaves the addition to the VM when optimization is off', () => {
    const result = compile('bolo(2 + 3);', { optimize: false });
    expect(result.optimized).toBeNull();
    expect(opcodes(result)).toContain('ADD_I');
  });

  it('stops before semantic analysis after a syntax error, but keeps the tree', () => {
    const result = compile('bolo(1);\nbolo(;');
    expect(result.parsed.program.items).toHaveLength(1);
    expect(result).toMatchObject({ semantic: null, ir: null, optimized: null, bytecode: null });
  });

  it('still parses after a lexical error, and lists errors in source order', () => {
    const { diagnostics } = compile('bolo(;\nbolo(@ 1);\nbolo(2;');
    expect(diagnostics.map((error) => [error.code, error.span.line])).toEqual([
      ['E201', 1],
      ['E101', 2],
      ['E201', 3],
    ]);
  });

  it('stops after a semantic error, but not after a warning', () => {
    expect(compile('bolo(y);')).toMatchObject({ ir: null, bytecode: null });
    const unused = compile('rakho x = 1;');
    expect(unused.diagnostics).toMatchObject([{ code: 'W401' }]);
    expect(unused.bytecode).not.toBeNull();
  });
});

describe('very large programs', () => {
  const repeat = (text: string, count: number) => text.repeat(count);

  it.each([
    ['brackets', `bolo(${repeat('(', 197)}1${repeat(')', 197)});`],
    ['a sum', `bolo(1${repeat(' + 1', 197)});`],
    ['nahi', `bolo(${repeat('nahi ', 197)}sahi);`],
    ['aur', `bolo(sahi${repeat(' aur sahi', 197)});`],
    ['blocks', `${repeat('{', 197)}bolo(1);${repeat('}', 197)}`],
  ])('every phase can handle %s at the nesting limit', (_name, source) => {
    expect(compile(source).diagnostics).toEqual([]);
    expect(compile(source).bytecode).not.toBeNull();
  });

  it('every phase can handle thousands of basic blocks', () => {
    const result = compile(`rakho x = 1;\n${repeat('agar (x > 0) { x = x + 1; }\n', 5000)}`);
    expect(result.diagnostics).toEqual([]);
    expect(result.ir?.functions[0].blocks.length).toBeGreaterThan(10_000);
    expect(result.bytecode).not.toBeNull();
  }, 30_000); // a busy computer needs more than the usual 5 seconds

  it('a function too big for WebAssembly still gets bytecode, and no error', () => {
    const many = (text: (i: number) => string) => Array.from({ length: 1001 }, (_, i) => text(i));
    const source = `scene f(${many((i) => `p${i}: number`).join(', ')}) { bolo(p1000); }\nf(${many(String).join(', ')});`;
    const result = compile(source);
    expect(result.wasm).toBeNull();
    expect(result.bytecode).not.toBeNull();
    expect(result.diagnostics.filter(({ severity }) => severity === 'error')).toEqual([]);
    expect(run(source, 'VM', true).output).toBe('1000\n');
  });
});
