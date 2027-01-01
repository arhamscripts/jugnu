import { expect, it } from 'vitest';
import { textOf } from '../../../tests/support/markup';
import { KEPT_LINE, TRACED_SOURCE } from '../../../tests/support/sampleTraces';
import type { Trace } from '../../compiler/trace/types';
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
