import { expect, it } from 'vitest';
import { savedTheme, saveTheme } from './theme';

function memory() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
}

it('is dark until the user chooses light, and remembers the choice', () => {
  const storage = memory();
  expect(savedTheme(() => storage)).toBe('dark');
  saveTheme('light', () => storage);
  expect(savedTheme(() => storage)).toBe('light');
  saveTheme('dark', () => storage);
  expect(savedTheme(() => storage)).toBe('dark');
});

it('works in a browser that forbids storage', () => {
  const forbidden = () => {
    throw new Error('SecurityError');
  };
  expect(savedTheme(forbidden)).toBe('dark');
  expect(() => saveTheme('light', forbidden)).not.toThrow();
});
