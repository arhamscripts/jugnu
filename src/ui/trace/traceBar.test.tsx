import { expect, it } from 'vitest';
import { textOf } from '../../../tests/support/markup';
import { KEPT_LINE, REMOVED_LINE, TRACED_SOURCE } from '../../../tests/support/sampleTraces';
import { compile } from '../../compiler/index';
import { link } from '../../compiler/trace/link';
import type { Trace } from '../../compiler/trace/types';
import { LanguageContext } from '../language/language';
import { TraceBar } from './TraceBar';
import { TraceContext } from './traceContext';

const bar = (trace: Trace | null, source = TRACED_SOURCE) =>
  textOf(
    <TraceContext value={{ trace, select: () => undefined }}>
      <TraceBar source={source} />
    </TraceContext>,
  );

it('the trace bar shows the traced code, or how to trace something', () => {
  expect(bar(null)).toContain('click karein');
  expect(bar(KEPT_LINE)).toBe('Chuna hua hissa: bolo(total); Hatayein');
});

it('the trace bar shortens long code to one line', () => {
  const source = 'bolo(1);\n'.repeat(100);
  const text = bar({ ...KEPT_LINE, span: { start: 0, end: 900, line: 1, column: 1 } }, source);
  expect(text).toContain('bolo(1); bolo(1);');
  expect(text).toContain('… Hatayein');
  expect(text.length).toBeLessThan(100);
});

it('the trace bar says which pass removed the traced line, and why', () => {
  expect(bar(REMOVED_LINE)).toBe(
    'Chuna hua hissa: rakho x = 5; Hatayein Optimizer ne hataya: x = 5 ' +
      '(dead-code-elimination). `x` ki value aage use ho gayi, is liye ye line hata di gayi.',
  );
  const english = textOf(
    <LanguageContext value="en">
      <TraceContext value={{ trace: REMOVED_LINE, select: () => undefined }}>
        <TraceBar source={TRACED_SOURCE} />
      </TraceContext>
    </LanguageContext>,
  );
  expect(english).toContain('The optimizer removed: x = 5 (dead-code-elimination). The value of');
});

it('the trace bar counts the other removals, because there can be thousands', () => {
  const result = compile(TRACED_SOURCE);
  const all = link(result, { kind: 'node', id: result.parsed.program.id });
  expect(all?.removed.length).toBeGreaterThan(2);
  expect(bar(all)).toContain(`Aur ${(all?.removed.length ?? 0) - 1} bhi hataye gaye.`);
});
