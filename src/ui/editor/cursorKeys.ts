const CURSOR_KEYS: ReadonlySet<string> = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End',
  'PageUp',
  'PageDown',
]);

/** Tells moving the cursor apart from typing, and from Tab, which only passes the text box. */
export function movesCursor(key: string): boolean {
  return CURSOR_KEYS.has(key);
}
