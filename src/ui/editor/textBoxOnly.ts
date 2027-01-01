type AsksBrowser = (query: string) => { matches: boolean };

/**
 * Monaco does not work well with an on-screen keyboard, so phones and tablets keep the text box.
 * The question is what the user *mainly* points with. A laptop that also has a touch screen has
 * a keyboard and a mouse or touchpad, and there Monaco is the better editor.
 */
export function usesTextBoxOnly(matchMedia: AsksBrowser): boolean {
  return matchMedia('(pointer: coarse)').matches;
}
