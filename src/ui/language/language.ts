import { createContext, useContext } from 'react';
import type { Language } from '../../compiler/diagnostics/catalog';

/** The language of the whole page, including error messages. */
export const LanguageContext = createContext<Language>('ur');

export function useLanguage(): Language {
  return useContext(LanguageContext);
}

/** A component's texts in both languages. A text missing from one of them is a type error. */
export function texts<T>(ur: T, en: NoInfer<T>): Record<Language, T> {
  return { ur, en };
}

/** The component's texts in the page's language. */
export function useTexts<T>(both: Record<Language, T>): T {
  return both[useLanguage()];
}
