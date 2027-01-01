import { describe, expect, it } from 'vitest';
import { run } from './support/run';

// SPEC section 11: each limit exactly at the limit, which works, and just over it, on both
// backends. These use the real limits. Optimization is off, because it may avoid a limit.
describe.each(['VM', 'WebAssembly'] as const)('limits on %s', (backend) => {
  const codes = (source: string) =>
    run(source, backend, false).errors.map(({ code, line }) => `${code} ${line}`);
  const withText = (length: number, source: string) =>
    `rakho text1 = "${'a'.repeat(length)}";\n${source}`;

  it('E505: 1,000 nested calls', () => {
    const countDown = (depth: number) =>
      `scene f(n: number) {\n  agar (n > 1) { f(n - 1); }\n}\nf(${depth});`;
    expect(codes(countDown(1000))).toEqual([]);
    expect(codes(countDown(1001))).toEqual(['E505 2']);
  });

  it('E505: calls that have returned do not count', () => {
    const source =
      'scene f(n: number): number { yelo n; }\nrakho x = 0;\nphirse (rakho i = 0; i < 3000; i = i + 1) { x = f(i); f(i); }\nbolo(x);';
    expect(run(source, backend, false)).toEqual({ output: '2999\n', errors: [] });
  });

  it('E506: 1,000,000 array slots, where each array uses its length plus one', () => {
    expect(codes('rakho a = bharo(999999, 1.5);\nbolo(a[999998]);')).toEqual([]);
    expect(codes('rakho a = bharo(1000000, 1);')).toEqual(['E506 1']);
    expect(codes('rakho a = bharo(999997, 1);\nrakho b = [1];\nrakho c = [1];')).toEqual(['E506 3']);
    expect(codes('rakho a = bharo(2147483647, 1);')).toEqual(['E506 1']);
  });

  it('E508: 10,000 lines', () => {
    const lines = (count: number) =>
      `phirse (rakho i = 0; i < ${count}; i = i + 1) {\n  bolo(i);\n}`;
    expect(codes(lines(10_000))).toEqual([]);
    expect(codes(lines(10_001))).toEqual(['E508 2']);
  });

  it('E508: 1,000,000 characters', () => {
    expect(codes(withText(499_999, 'bolo(text1, text1);'))).toEqual([]);
    expect(codes(withText(500_000, 'bolo(text1, text1);'))).toEqual(['E508 2']);
  });

  it('E509: one text of 1,000,000 units', () => {
    expect(codes(withText(999_999, 'rakho b = text1 + "b";'))).toEqual([]);
    expect(codes(withText(999_999, 'rakho b = text1 + "bb";'))).toEqual(['E509 2']);
  });

  it('E509: 50,000,000 units in one run, where each text costs its length plus 16', () => {
    const joins = (count: number, last = '') =>
      withText(
        999_984,
        `phirse (rakho i = 0; i < ${count}; i = i + 1) { rakho b = text1 + ""; }\n${last}`,
      );
    expect(codes(joins(50))).toEqual([]);
    expect(codes(joins(51))).toEqual(['E509 2']);
    expect(codes(joins(50, 'rakho c = text(1);'))).toEqual(['E509 3']);
  });
});
