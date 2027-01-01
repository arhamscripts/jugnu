import type { editor } from 'monaco-editor/editor';

interface Colours {
  surface: string;
  text: string;
  muted: string;
  border: string;
  error: string;
  accent: string;
  keyword: string;
  number: string;
  string: string;
  escape: string;
}

// Monaco cannot read CSS variables, so the first six are copies of the ones in styles.css. A test
// compares them. None of them is the glow, which is only for the traced item.
export const LIGHT: Colours = {
  surface: '#ffffff',
  text: '#22242b',
  muted: '#5c5f69',
  border: '#c9c4b8',
  error: '#b3261e',
  accent: '#8a5200',
  keyword: '#7a3e9d',
  number: '#0b5cad',
  string: '#1c6b3a',
  escape: '#a3276b',
};

export const DARK: Colours = {
  surface: '#1d2029',
  text: '#e9e7e1',
  muted: '#a9adba',
  border: '#3b4050',
  error: '#ff9c94',
  accent: '#ffc857',
  keyword: '#cfaaf5',
  number: '#8ec5ff',
  string: '#7fd99f',
  escape: '#f5a8d0',
};

/** `scopes` in highlight.ts are the tokens here. */
export function themeOf(colours: Colours, base: 'vs' | 'vs-dark'): editor.IStandaloneThemeData {
  return {
    base,
    inherit: true,
    rules: [
      { token: '', foreground: colours.text },
      { token: 'keyword', foreground: colours.keyword, fontStyle: 'bold' },
      { token: 'number', foreground: colours.number },
      { token: 'string', foreground: colours.string },
      { token: 'string.escape', foreground: colours.escape },
      { token: 'comment', foreground: colours.muted, fontStyle: 'italic' },
      { token: 'operator', foreground: colours.text },
      { token: 'invalid', foreground: colours.error },
    ],
    colors: {
      'editor.background': colours.surface,
      'editor.foreground': colours.text,
      'editorLineNumber.foreground': colours.muted,
      'editorLineNumber.activeForeground': colours.text,
      'editorError.foreground': colours.error,
      'editorWarning.foreground': colours.accent,
      // Yellow and orange in Monaco's own themes, which is too much like the glow.
      'editor.rangeHighlightBackground': '#00000000',
      'editor.findMatchBackground': `${colours.number}66`,
      'editor.findMatchHighlightBackground': `${colours.number}33`,
      'editorWidget.background': colours.surface,
      'editorWidget.foreground': colours.text,
      'editorWidget.border': colours.border,
      'editorHoverWidget.background': colours.surface,
      'editorHoverWidget.border': colours.border,
      'editorSuggestWidget.background': colours.surface,
      'editorSuggestWidget.border': colours.border,
    },
  };
}
