import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { textOf } from '../../../tests/support/markup';
import { KEPT_LINE } from '../../../tests/support/sampleTraces';
import { compile } from '../../compiler/index';
import type { Trace } from '../../compiler/trace/types';
import { LanguageContext } from '../language/language';
import { TraceContext } from '../trace/traceContext';
import { CodePanel } from './CodePanel';

const good = compile('bol(2 + 3);');
if (!good.bytecode || !good.wasm) throw new Error('The sample program should compile');
const { bytecode, wasm } = good;

describe('Code', () => {
  it('Code shows the bytecode beside the WAT', () => {
    const text = textOf(<CodePanel bytecode={bytecode} wat={wasm.wat} />);
    expect(text).toContain('PUSH 5 PRINT 1 RETURN');
    expect(text).toContain('(module');
    expect(text).toContain('i32.const 5 call $host.printNumber');
  });

  it('Code shows the bytecode, and says so if the program runs only on the VM', () => {
    const text = textOf(<CodePanel bytecode={bytecode} wat={null} />);
    expect(text).toContain('PUSH 5 PRINT 1 RETURN');
    expect(text).toContain('WebAssembly ke liye bohat bara hai');
    expect(text).toContain('sirf VM par');
  });

  it('Code says in English that the program runs only on the VM', () => {
    const text = textOf(
      <LanguageContext value="en">
        <CodePanel bytecode={bytecode} wat={null} />
      </LanguageContext>,
    );
    expect(text).toContain('too big for WebAssembly, so it runs only on the VM');
  });
});

describe('tracing in Code', () => {
  const show = (source: string, traceOf: (ids: number[]) => Trace | null) => {
    const result = compile(source);
    if (!result.bytecode || !result.wasm) throw new Error('The program should compile');
    const ids = result.bytecode.functions.flatMap(({ code }) => code.map(({ id }) => id));
    return renderToStaticMarkup(
      <TraceContext value={{ trace: traceOf(ids), select: () => undefined }}>
        <CodePanel bytecode={result.bytecode} wat={result.wasm.wat} />
      </TraceContext>,
    );
  };
  const traced = (html: string) =>
    Array.from(html.matchAll(/<li aria-current="true">(.*?)<\/li>/g), ([, row]) =>
      row.replace(/<[^>]+>/g, ''),
    );

  it('lights up the bytecode and the WAT of the traced instruction', () => {
    const html = show('bolo(1);\nbolo(2);', (ids) => ({ ...KEPT_LINE, instrIds: new Set([ids[0]]) }));
    expect(traced(html)).toEqual([
      'PUSH 1',
      'PRINT 1',
      '    i32.const 1',
      '    call $host.printNumber',
      expect.stringMatching(/^ {4}i32\.const \d+ ;; node$/),
      '    call $host.printEnd',
    ]);
  });

  it('marks nothing without a trace', () => {
    expect(traced(show('bolo(1);', () => null))).toEqual([]);
  });

  it('lets the user pick every instruction, but no line that comes from none', () => {
    const html = show('bolo(1);', () => null);
    const picked = Array.from(html.matchAll(/class="pick"[^>]*><code>(.*?)<\/code>/g), ([, row]) => row);
    expect(picked).toContain('PRINT 1');
    expect(picked).toContain('    call $host.printEnd');
    expect(html).toContain('<li><code>(module</code></li>');
    expect(html).toMatch(/<li><code> {2}\(func \$&lt;main&gt;<\/code><\/li>/);
  });

  it('numbers the instructions of each function from 0, as jumps do', () => {
    const html = show('scene f(n: number) { bolo(n); }\nf(1); f(2);', () => null);
    expect(html.match(/<ol start="0">/g)).toHaveLength(2);
  });

  it('draws 500 rows of a huge function, and keeps the heading and the numbers', () => {
    const source = Array.from({ length: 600 }, (_, i) => `bolo(${i});`).join('\n');
    const html = show(source, (ids) => ({ ...KEPT_LINE, instrIds: new Set([ids[700]]) }));
    expect(html.match(/<li/g)).toHaveLength(1000); // in both lists together
    expect(html).toMatch(/<h3>&lt;main&gt;<\/h3><ol start="500">/);
    expect(traced(html)).toContain('PUSH 350');
  });
});
