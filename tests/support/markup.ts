import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

/** The text a component shows, without its tags. */
export function textOf(element: ReactElement): string {
  return renderToStaticMarkup(element)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}
