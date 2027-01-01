import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { compile } from '../../compiler/index';
import { formatTime } from '../phases/phaseStatus';
import { phaseTabs } from '../phases/phaseTabs';
import { SidesView, type Side } from './Sides';
import { Tabs } from './Tabs';

describe('the editor and the phases', () => {
  const draw = (isNarrow: boolean, side: Side) =>
    renderToStaticMarkup(
      <SidesView
        isNarrow={isNarrow}
        side={side}
        onSide={() => undefined}
        code={<p>the editor</p>}
        phases={<p>the phases</p>}
      />,
    );

  it('are beside each other on a wide screen, whatever was chosen on a narrow one', () => {
    for (const html of [draw(false, 'code'), draw(false, 'phases')]) {
      expect(html).toContain('<div class="side"><p>the editor</p></div>');
      expect(html).toContain('the phases');
      expect(html).not.toContain('role="tab');
    }
  });

  it('are two tabs on a narrow screen', () => {
    const code = draw(true, 'code');
    expect(code).toMatch(/aria-selected="true"[^>]*>Editor</);
    expect(code).not.toContain('hidden=""');
    expect(code).not.toContain('the phases');

    const phases = draw(true, 'phases');
    expect(phases).toMatch(/aria-selected="true"[^>]*>Phases</);
    expect(phases).toMatch(/hidden=""[^>]*><p>the editor/); // still there, so it can be undone
    expect(phases).toContain('the phases');
  });
});

describe('the time of a phase', () => {
  it('is written so that it can be read at a glance', () => {
    expect([0, 0.04, 0.1, 1.26, 9.94, 12.4, 1234.5].map(formatTime)).toEqual([
      '< 0.1 ms', '< 0.1 ms', '0.1 ms', '1.3 ms', '9.9 ms', '12 ms', '1235 ms',
    ]);
  });

  it('is on the tab of every phase that ran, also of the one with the error', () => {
    let time = 0;
    const result = compile('bolo(y);', { now: () => (time += 2) });
    const html = renderToStaticMarkup(
      <Tabs label="" tabs={phaseTabs(result, 'en')} selected="tokens" onSelect={() => undefined} />,
    );
    expect(html.match(/class="time">2\.0 ms</g)).toHaveLength(3);
  });
});
