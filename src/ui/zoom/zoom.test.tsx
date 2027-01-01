import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { zoomAfterKey, zoomIn, zoomOut } from './zoom';
import { ZoomBox } from './ZoomBox';

describe('zooming', () => {
  it('goes through the sizes and stops at both ends', () => {
    const sizes = [100];
    while (zoomIn(sizes[sizes.length - 1]) !== sizes[sizes.length - 1]) {
      sizes.push(zoomIn(sizes[sizes.length - 1]));
    }
    expect(sizes).toEqual([100, 125, 150, 200]);
    expect(zoomOut(100)).toBe(75);
    expect(zoomOut(25)).toBe(25);
  });

  it('works with the keyboard, and leaves other keys alone', () => {
    expect(['+', '=', '-', '0'].map((key) => zoomAfterKey(key, 150))).toEqual([200, 200, 125, 100]);
    expect(['ArrowDown', 'Enter', 'a', '1'].map((key) => zoomAfterKey(key, 150))).toEqual([
      null, null, null, null,
    ]);
  });

  it('shows its content at the chosen size, and the last button as used up', () => {
    const html = renderToStaticMarkup(
      <ZoomBox label="Graph" zoom={200} onZoom={() => undefined}>
        content
      </ZoomBox>,
    );
    expect(html).toContain('<div style="zoom:2">content</div>');
    expect(html).toMatch(/aria-label="Bara karein"[^>]*aria-disabled="true"/);
    expect(html).toMatch(/aria-label="Chhota karein"[^>]*aria-disabled="false"/);
  });
});
