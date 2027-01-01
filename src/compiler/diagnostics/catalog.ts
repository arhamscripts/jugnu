import type { Diagnostic } from '../shared/types';

export type Language = 'ur' | 'en';
type Message = Record<Language, string>;

/** Every message, by code (SPEC section 6). `{name}` is filled from the diagnostic's args. */
export const catalog: Readonly<Record<string, Message>> = {
  E101: {
    ur: '{text} Jugnu ka hissa nahi hai.',
    en: '{text} is not part of Jugnu.',
  },
  E103: {
    ur: '{text} sahi number nahi hai. Number ke foran baad harf nahi aa sakta.',
    en: '{text} is not a valid number. A letter cannot come right after a number.',
  },
  E104: {
    ur: '{text} bohat bara number hai. Sab se bara number {max} hai.',
    en: '{text} is too large. The largest number is {max}.',
  },
  E201: {
    ur: 'Yahan {expected} hona chahiye tha, lekin {found} mila.',
    en: 'Expected {expected} but found {found}.',
  },
};

// Arguments that name part of the grammar instead of quoting the user's code.
// No token can look like `<eof>`, so these never clash with something the user typed.
const grammarTerms: Readonly<Record<string, Message>> = {
  '<expression>': { ur: 'koi value', en: 'a value' },
  '<statement>': { ur: 'koi statement', en: 'a statement' },
  '<eof>': { ur: 'program ka end', en: 'the end of the program' },
};

export function formatDiagnostic(diagnostic: Diagnostic, language: Language): string {
  const { code, args, span } = diagnostic;
  if (!Object.hasOwn(catalog, code)) throw new Error(`${code} is not in the catalog`);

  const text = catalog[code][language].replace(/\{(\w+)\}/g, (_match, name: string) => {
    if (!Object.hasOwn(args, name)) throw new Error(`${code} needs the argument "${name}"`);
    const value = args[name];
    return Object.hasOwn(grammarTerms, value) ? grammarTerms[value][language] : `\`${value}\``;
  });
  return `Line ${span.line}: ${text}`;
}
