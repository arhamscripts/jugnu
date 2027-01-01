import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { textOf } from '../../../tests/support/markup';
import { KEPT_LINE } from '../../../tests/support/sampleTraces';
import { compile } from '../../compiler/index';
import { LanguageContext } from '../language/language';
import { TraceContext } from '../trace/traceContext';
import { StepPanel, StepView } from './StepPanel';
import { move, start, type Move } from './stepping';

const english = (element: React.ReactElement) => (
  <LanguageContext value="en">{element}</LanguageContext>
);

/** The view after pressing these buttons. */
function after(source: string, ...kinds: Move[]) {
  let session = start(compile(source), false);
  for (const kind of kinds) session = move(session, kind);
  return <StepView source={source} view={session.running?.view ?? null} />;
}
const rows = (element: React.ReactElement) => renderToStaticMarkup(element).match(/<li/g)?.length;

describe('Steps', () => {
  it('says what to do if there is no program, or if it has errors', () => {
    expect(textOf(<StepPanel result={null} />)).toContain('Step dabayein');
    expect(textOf(<StepPanel result={compile('bolo(x);')} />)).toContain('Problems dekhein');
    expect(textOf(english(<StepPanel result={compile('bolo(x);')} />))).toContain('See Problems');
  });

  it('opens at the first instruction of the unoptimized code, without tracing anything', () => {
    const select = vi.fn();
    const html = renderToStaticMarkup(
      <TraceContext value={{ trace: null, select }}>
        <StepPanel result={compile('bolo(2 + 3);')} />
      </TraceContext>,
    );
    expect(html).toContain('ADD_I');
    expect(html).toMatch(/<li class="next"><span aria-hidden="true">▶<\/span><code>PUSH 2</);
    expect(html).not.toContain('checked=""');
    expect(select).not.toHaveBeenCalled();
  });

  it('shows the line, the stack, the variables, the calls and the output', () => {
    const source = 'scene f(n: number) {\n  bolo("a", n / 2.0);\n}\nbolo("x");\nf(5);';
    const text = textOf(english(after(source, 'line', 'line', 'step', 'step', 'step')));
    expect(text).toContain('Line 2: bolo("a", n / 2.0);');
    expect(text).toContain('0 n 5 1 t1 5.0 2 t2 not set yet');
    expect(text).toContain('Calls (innermost first) f <main>');
    expect(text).toContain('Output x');
  });

  it('is in the language of the page', () => {
    const view = after('rakho x = 1;\nbolo(x);');
    expect(textOf(view)).toContain('abhi value nahi mili');
    expect(textOf(english(view))).not.toMatch(/abhi|Khali|Naam|Qadam/);
  });

  it('shows the error that stopped the program, and how a program ends', () => {
    const failed = textOf(after('bolo(1);\nbolo(1 / 0);', 'many'));
    expect(failed).toContain('Error E501 Line 2: Zero se divide nahi kar sakte.');
    expect(textOf(after('bolo(1);', 'many'))).toContain('Program khatam ho gaya.');
    expect(textOf(english(after('bolo(1);', 'line', 'line')))).toContain('The program has ended.');
  });

  it('says that a loop on one line does not end', () => {
    expect(textOf(english(after('jabtak (sahi) { }', 'line')))).toContain('still on the same line');
  });

  it('says that a crash is the fault of Jugnu', () => {
    expect(textOf(<StepView source="" view={null} />)).toContain('Jugnu ki apni ghalti');
  });

  it('lights up the traced instructions', () => {
    const html = renderToStaticMarkup(
      <TraceContext value={{ trace: { ...KEPT_LINE, instrIds: new Set([2]) }, select: vi.fn() }}>
        {after('bolo(1);\nbolo(2);')}
      </TraceContext>,
    );
    expect(html.match(/aria-current="true"/g)).toHaveLength(2);
  });
});

describe('Steps with a huge program', () => {
  it('draws 500 instructions around the next one', () => {
    const source = Array.from({ length: 2000 }, (_, i) => `bolo(${i});`).join('\n');
    const view = after(source, 'many');
    expect(rows(view)).toBe(501); // and one call
    expect(renderToStaticMarkup(view)).toContain('<ol start="1000">');
    expect(textOf(english(view))).toContain('1000 to 1499 of 4001');
  });

  it('draws the 100 innermost calls and says how many are hidden', () => {
    const source = 'scene f(n: number) {\n  f(n + 1);\n}\nf(0);';
    const view = after(source, 'many', 'many', 'many', 'many', 'many', 'many', 'many');
    expect(textOf(english(view))).toContain('901 more are not shown.');
    expect(textOf(view)).toContain('Mazeed 901 nahi dikhaye.');
  });

  it('draws the top 100 values of the stack', () => {
    const view = after(`rakho a = [${Array(1500).fill(7).join(', ')}];\nbolo(a[0]);`, 'many');
    expect(textOf(english(view))).toContain('900 more are not shown.');
  });

  it('draws the end of a long output', () => {
    const view = after(`bolo("${'a'.repeat(50_000)}b");`, 'many');
    expect(textOf(english(view))).toContain('The first 40002 characters are not shown.');
    expect(renderToStaticMarkup(view).length).toBeLessThan(15_000);
  });

  it('does not slow down with an array of 999,999 elements', () => {
    const source = 'rakho a = bharo(999999, 1);\nbolo(a[5]);\nbolo(a[6]);';
    let session = move(start(compile(source), false), 'line');
    const before = performance.now();
    let html = '';
    while (!session.running?.view.isFinished) {
      const view = session.running?.view ?? null;
      html = renderToStaticMarkup(english(<StepView source={source} view={view} />));
      session = move(session, 'step');
    }
    expect(html).toContain('(999899 more values)');
    expect(html.length).toBeLessThan(20_000);
    expect(performance.now() - before).toBeLessThan(1000);
  });
});
