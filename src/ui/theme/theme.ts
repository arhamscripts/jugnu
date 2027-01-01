import { createContext, useContext } from 'react';

export type Theme = 'dark' | 'light';

const KEY = 'jugnu-theme';

/** styles.css follows the page by itself. This is for Monaco, which must be told. */
export const ThemeContext = createContext<Theme>('dark');

export function useTheme(): Theme {
  return useContext(ThemeContext);
}

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

/** The theme chosen on an earlier visit. Dark if there is none (SPEC section 9.4). */
export function savedTheme(storage: () => Storage): Theme {
  try {
    return storage().getItem(KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark'; // a browser can forbid storage, and even reading the property then throws
  }
}

export function saveTheme(theme: Theme, storage: () => Storage): void {
  try {
    storage().setItem(KEY, theme);
  } catch {
    // The switch still works. It is only forgotten after this visit.
  }
}
