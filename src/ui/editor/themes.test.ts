import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DARK, LIGHT } from './themes';

const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');

function pageColours(name: string): string[] {
  const pair = new RegExp(`--${name}: light-dark\\((#\\w+), (#\\w+)\\)`).exec(css);
  return pair ? pair.slice(1) : [];
}

/** How well two colours can be told apart, from 1 to 21, as WCAG defines it. */
function contrast(first: string, second: string): number {
  const brightness = (colour: string) => {
    const [red, green, blue] = [1, 3, 5].map((start) => {
      const part = parseInt(colour.slice(start, start + 2), 16) / 255;
      return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const [dark, light] = [brightness(first), brightness(second)].sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
}

describe('the colours of the editor', () => {
  it.each(['surface', 'text', 'muted', 'border', 'error', 'accent'] as const)(
    'has the same %s as the page',
    (name) => {
      expect(pageColours(name)).toEqual([LIGHT[name], DARK[name]]);
    },
  );

  it('does not use the glow of the traced item', () => {
    const glow = pageColours('glow');
    expect(glow).toHaveLength(2);
    expect(Object.values(LIGHT)).not.toContain(glow[0]);
    expect(Object.values(DARK)).not.toContain(glow[1]);
  });

  it.each(['text', 'muted', 'error', 'keyword', 'number', 'string', 'escape'] as const)(
    'can be read easily, also on the glow: %s',
    (name) => {
      const [lightGlow, darkGlow] = pageColours('glow');
      for (const background of [LIGHT.surface, lightGlow]) {
        expect(contrast(LIGHT[name], background)).toBeGreaterThan(4.5);
      }
      for (const background of [DARK.surface, darkGlow]) {
        expect(contrast(DARK[name], background)).toBeGreaterThan(4.5);
      }
    },
  );
});
