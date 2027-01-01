import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { movesCursor } from './cursorKeys';
import { Editor } from './Editor';
import { usesTextBoxOnly } from './textBoxOnly';

describe('the editor', () => {
  it('begins as a plain text box with a label, before Monaco has loaded', () => {
    const html = renderToStaticMarkup(
      <Editor source="bolo(1 < 2);" onEdit={() => undefined} problems={null} />,
    );
    expect(html).toContain('<label for="source">Code</label>');
    expect(html).toMatch(/<textarea id="source".*>bolo\(1 &lt; 2\);<\/textarea>/);
  });

  it('stays a text box where the user mainly points with a finger', () => {
    const phone = (query: string) => ({ matches: query === '(pointer: coarse)' });
    // The touch screen is only one of the ways to point, and not the main one.
    const laptopWithTouch = (query: string) => ({
      matches: query === '(pointer: fine)' || query === '(any-pointer: coarse)',
    });
    expect(usesTextBoxOnly(phone)).toBe(true);
    expect(usesTextBoxOnly(laptopWithTouch)).toBe(false);
  });

  it('traces the code when a key moves the cursor, but not for typing or passing by', () => {
    expect(['ArrowLeft', 'ArrowDown', 'End', 'PageUp'].every(movesCursor)).toBe(true);
    expect(['a', 'Enter', 'Backspace', 'Tab', 'Shift'].some(movesCursor)).toBe(false);
  });
});
