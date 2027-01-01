import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { textOf } from '../../../tests/support/markup';
import { KEPT_LINE, REMOVED_LINE, TRACED_SOURCE } from '../../../tests/support/sampleTraces';
import { compile } from '../../compiler/index';
import { link } from '../../compiler/trace/link';
import type { Trace } from '../../compiler/trace/types';
import { LanguageContext } from '../language/language';
import { OptimizePanel } from '../optimize/OptimizePanel';
import { TraceContext } from '../trace/traceContext';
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

it('Optimize shows both versions as lists, without the switch to a graph', () => {
  const html = renderToStaticMarkup(
    <OptimizePanel before={ir} result={optimized} symbols={semantic.symbols} />,
  );
  expect(html).not.toContain('type="radio"');
  const panel = renderToStaticMarkup(<IRPanel ir={ir} symbols={semantic.symbols} />);
  expect(panel.match(/type="radio"/g)).toHaveLength(2);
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

describe('tracing', () => {
  const traced = compile(TRACED_SOURCE);
  if (!traced.semantic || !traced.ir || !traced.optimized) throw new Error('It should compile');
  const { semantic: names, ir: before, optimized: after } = traced;
  const draw = (panel: ReactElement, trace: Trace | null) =>
    renderToStaticMarkup(
      <TraceContext value={{ trace, select: () => undefined }}>{panel}</TraceContext>,
    );
  /** The text of every marked row. */
  const marked = (html: string) =>
    Array.from(html.matchAll(/<li[^>]*aria-current="true">(.*?)<\/li>/g), ([, row]) =>
      row.replace(/<[^>]+>/g, ''),
    );
  const optimize = <OptimizePanel before={before} result={after} symbols={names.symbols} />;

  it('IR marks the instructions of the traced line', () => {
    const panel = <IRPanel ir={before} symbols={names.symbols} />;
    expect(marked(draw(panel, KEPT_LINE))).toEqual(['print total']);
    expect(marked(draw(panel, null))).toEqual([]);
  });

  it('Optimize marks a line that is gone only on the left, and says why it went', () => {
    expect(marked(draw(optimize, REMOVED_LINE))).toEqual([
      'x = 5', // before, and not after
      'Round 1, &lt;main&gt;, dead-code-elimination: x = 5 → hata diya' +
        '`x` ki value aage use ho gayi, is liye ye line hata di gayi.',
    ]);
  });

  it('Optimize gives the reason only at the change that removed something', () => {
    const trace = link(traced, { kind: 'source', offset: TRACED_SOURCE.indexOf('* 10') });
    const changes = marked(draw(optimize, trace)).filter((row) => row.startsWith('Round'));
    expect(changes.length).toBeGreaterThan(1); // folded first, then removed
    expect(changes.filter((row) => row.includes('is liye'))).toEqual([changes.at(-1)]);
  });

  it('Optimize marks a line that stayed on both sides, with its changes', () => {
    const rows = marked(draw(optimize, KEPT_LINE));
    expect(rows.slice(0, 2)).toEqual(['print total', 'print 25']);
    expect(rows.slice(2)).toEqual([
      'Round 1, &lt;main&gt;, copy-propagation: print total → print t2',
      'Round 2, &lt;main&gt;, copy-propagation: print t2 → print 25',
    ]);
  });

  it('headings and labels cannot be picked, but every instruction can', () => {
    const html = draw(<IRPanel ir={before} symbols={names.symbols} />, null);
    expect(html.match(/class="pick"/g)).toHaveLength(6);
    expect(html).toContain('<li class="function"><strong>&lt;main&gt;</strong></li>');
  });

  it('draws only part of a very big program, and jumps to the traced row', () => {
    const source = 'rakho x = 1;\n' + 'x = x + 1;\n'.repeat(2000) + 'bolo(x);';
    const big = compile(source);
    if (!big.semantic || !big.ir || !big.optimized) throw new Error('It should compile');
    const trace = link(big, { kind: 'source', offset: source.length - 2 });
    const { symbols } = big.semantic;
    const html = draw(
      <OptimizePanel before={big.ir} result={big.optimized} symbols={symbols} />,
      trace,
    );
    expect(html.match(/<li/g)?.length).toBeLessThanOrEqual(1500); // three lists
    expect(marked(html)[0]).toBe('print x');
  });
});

it('Optimize follows the language of the page', () => {
  const english = textOf(
    <LanguageContext value="en">
      <OptimizePanel before={ir} result={optimized} symbols={semantic.symbols} />
    </LanguageContext>,
  );
  expect(english).toContain('Before (3 instructions)');
  expect(english).toMatch(/→ removed/);
  expect(english).not.toMatch(/Pehle|Baad|hata/);
});
