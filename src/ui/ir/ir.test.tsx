import { describe, expect, it } from 'vitest';
import { textOf } from '../../../tests/support/markup';
import { compile } from '../../compiler/index';
import { OptimizePanel } from '../optimize/OptimizePanel';
import { IRPanel } from './IRPanel';

const good = compile('bol(2 + 3);');
if (!good.semantic || !good.ir || !good.optimized) throw new Error('The sample program should compile');
const { semantic, ir, optimized } = good;

describe('Optimize', () => {
  it('Optimize shows both versions, and each change with its round and function', () => {
    const text = textOf(<OptimizePanel before={ir} result={optimized} symbols={semantic.symbols} />);
    expect(text).toContain('<main> t1 = 2 + 3 print t1 return');
    expect(text).toContain('Round 1, <main>, constant-folding: t1 = 2 + 3 → t1 = 5');
  });
});

describe('IR', () => {
  const { semantic: names, ir: blocks } = compile(
    'scene f(a: number, b: text[]) {\n  agar (a > 0) { rakho c = a; bolo(c, b[0]); }\n}\nf(1, ["x"]);',
  );
  if (!names || !blocks) throw new Error('The program should compile');

  it('IR shows every function and labels its blocks', () => {
    const text = textOf(<IRPanel ir={blocks} symbols={names.symbols} />);
    expect(text).toContain('<main> t1 = ["x"]');
    expect(text).toContain('f B0: t1 = a > 0 if t1 jump B1 else B2 B1:');
  });
});
