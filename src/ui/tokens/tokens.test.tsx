import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { textOf } from '../../../tests/support/markup';
import { REMOVED_LINE, TRACED_SOURCE } from '../../../tests/support/sampleTraces';
import { compile } from '../../compiler/index';
import { TraceContext } from '../trace/traceContext';
import { TokensPanel } from './TokensPanel';

describe('Tokens', () => {
  it('Tokens shows the typed spelling and the canonical keyword', () => {
    expect(textOf(<TokensPanel tokens={compile('bol(2 + 3);').lexed.tokens} />)).toContain('bol bolo keyword 1 1');
  });

  it('Tokens draws only part of a very big program', () => {
    const { lexed } = compile('bolo(1);\n'.repeat(1000));
    const html = renderToStaticMarkup(<TokensPanel tokens={lexed.tokens} />);
    expect(html.match(/<tr/g)).toHaveLength(501); // with the heading
    expect(html).toContain('kul 5001');
  });

  it('Tokens marks the tokens of the traced item', () => {
    const { lexed } = compile(TRACED_SOURCE);
    const html = renderToStaticMarkup(
      <TraceContext value={{ trace: REMOVED_LINE, select: () => undefined }}>
        <TokensPanel tokens={lexed.tokens} />
      </TraceContext>,
    );
    expect(html.match(/<tr aria-current="true">/g)).toHaveLength(5); // rakho x = 5 ;
  });
});
