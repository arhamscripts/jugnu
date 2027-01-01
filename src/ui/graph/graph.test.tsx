import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { compile } from '../../compiler/index';
import { link } from '../../compiler/trace/link';
import type { Selection } from '../../compiler/trace/types';
import { IRPanel } from '../ir/IRPanel';
import { LanguageContext } from '../language/language';
import { TraceContext } from '../trace/traceContext';
import { FIRST_VIEWS, PanelViewsContext } from '../view/panelViews';

const SOURCE = `scene f(n: number): number {
  agar (n > 1) { yelo 1; }
  yelo 2;
}
rakho i = 0;
jabtak (i < 3) { i = i + f(i); }
bolo(i);
`;

function draw(source: string, selection: Selection | null = null, language: 'ur' | 'en' = 'ur') {
  const result = compile(source);
  if (!result.ir || !result.semantic) throw new Error('The program should compile');
  const trace = selection && link(result, selection);
  return renderToStaticMarkup(
    <LanguageContext value={language}>
      <PanelViewsContext value={{ views: { ...FIRST_VIEWS, ir: 'graph' }, change: () => undefined }}>
        <TraceContext value={{ trace, select: () => undefined }}>
          <IRPanel ir={result.ir} symbols={result.semantic.symbols} />
        </TraceContext>
      </PanelViewsContext>
    </LanguageContext>,
  );
}
const count = (html: string, part: string) => html.split(part).length - 1;
const shownFunction = (html: string) => /<option[^>]*selected=""[^>]*>([^<]*)/.exec(html)?.[1];
const marked = (html: string) =>
  Array.from(html.matchAll(/<li[^>]*aria-current="true"[^>]*>(.*?)<\/li>/g), ([, row]) =>
    row.replace(/<[^>]+>/g, ''),
  );

describe('the control flow graph', () => {
  it('draws the blocks of one function, and its jumps with their conditions', () => {
    const html = draw(SOURCE);
    expect(shownFunction(html)).toBe('&lt;main&gt;');
    expect(count(html, '<section')).toBe(4); // before the loop, its condition, its body, after it
    expect(count(html, '<polyline')).toBe(4);
    expect(count(html, '<g class="back"')).toBe(1);
    expect(html).toMatch(/<text[^>]*>sahi<\/text>/);
    expect(draw(SOURCE, null, 'en')).toMatch(/<text[^>]*>false<\/text>/);
  });

  it('goes to the function with the traced line, and marks the instructions', () => {
    const html = draw(SOURCE, { kind: 'source', offset: SOURCE.indexOf('yelo 2') });
    expect(shownFunction(html)).toBe('f');
    expect(marked(html)).toEqual(['return 2']);
  });

  it('draws a function with 500 lines, and explains why a bigger one has only a list', () => {
    const prints = (lines: number) => 'bolo(1);'.repeat(lines - 1); // the last line is `return`
    expect(count(draw(prints(500)), '<section')).toBe(1);
    const tooBig = draw(prints(501), null, 'en');
    expect(count(tooBig, '<section')).toBe(0);
    expect(tooBig).toContain('501 lines, and the limit is 500');
  });
});
