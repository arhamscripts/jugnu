// Everything that needs Monaco itself. Import this file only with `import()`: it is big, so it
// must stay out of the code that the page waits for. Only the features named here are included.
import { editor, KeyCode, KeyMod, languages, Range } from 'monaco-editor/editor';
import EditorWorker from 'monaco-editor/editor/editor.worker?worker';
import 'monaco-editor/features/bracketMatching/register';
import 'monaco-editor/features/clipboard/register';
import 'monaco-editor/features/codicon/register';
import 'monaco-editor/features/comment/register';
import 'monaco-editor/features/cursorUndo/register';
import 'monaco-editor/features/find/register';
import 'monaco-editor/features/gotoError/register';
import 'monaco-editor/features/hover/register';
import 'monaco-editor/features/linesOperations/register';
import 'monaco-editor/features/multicursor/register';
import 'monaco-editor/features/wordOperations/register';
// Completions. `features/suggest/register` would be the documented way, but in Monaco 0.58 it
// leaves out the list itself.
import 'monaco-editor/editor/contrib/suggest/browser/suggestController';
import type { Language } from '../../compiler/diagnostics/catalog';
import type { Diagnostic, Span } from '../../compiler/shared/types';
import { keywordCompletions } from './completions';
import { highlightLine } from './highlight';
import { linesOf } from './lines';
import { toMarkers } from './markers';
import { DARK, LIGHT, themeOf } from './themes';

/** What is selected in the text. `start` and `end` are equal when it is only a cursor. */
export interface Cursor {
  start: number;
  end: number;
}

interface Options {
  source: string;
  label: string;
  onEdit: (source: string) => void; // only for changes by the user
  onPick: (offset: number) => void; // the user clicked, or moved the cursor
}

export type CodeEditor = ReturnType<typeof openMonaco>;

const LANGUAGE = 'jugnu';

globalThis.MonacoEnvironment = { getWorker: () => new EditorWorker() };
defineLanguage();
editor.defineTheme('jugnu-light', themeOf(LIGHT, 'vs'));
editor.defineTheme('jugnu-dark', themeOf(DARK, 'vs-dark'));
// Tab has to leave the editor even while completions are open, so only Enter accepts one.
editor.addKeybindingRules([
  { keybinding: KeyCode.Tab, command: '-acceptSelectedSuggestion' },
  { keybinding: KeyMod.Shift | KeyCode.Tab, command: '-acceptAlternativeSelectedSuggestion' },
]);

/** Opens an editor inside `host`. It fills it, and follows its size. */
export function openMonaco(host: HTMLElement, { source, label, onEdit, onPick }: Options) {
  const model = editor.createModel(source, LANGUAGE);
  const code = editor.create(host, {
    model,
    ariaLabel: label,
    automaticLayout: true,
    fixedOverflowWidgets: true, // or the completions would be cut off at the edge of the editor
    tabFocusMode: true, // Tab and Shift+Tab leave the editor
    fontFamily: 'ui-monospace, Consolas, monospace',
    fontSize: parseFloat(getComputedStyle(document.documentElement).fontSize), // 1rem
    lineHeight: 1.5,
    lineNumbersMinChars: 3,
    padding: { top: 12, bottom: 12 },
    wordWrap: 'on',
    minimap: { enabled: false },
    scrollBeyondLastLine: false,
    scrollbar: { alwaysConsumeMouseWheel: false }, // at the end, the wheel scrolls the page
    wordBasedSuggestions: 'off',
  });
  // Only now, because opening an editor sets these to their defaults again.
  model.updateOptions({
    tabSize: 2,
    // One of the colours that Monaco gives to brackets looks like the glow.
    bracketColorizationOptions: { enabled: false, independentColorPoolPerBracketType: false },
  });
  const tracedCode = code.createDecorationsCollection();
  let current = source;
  let isReplacing = false;

  keepLineEnds();

  /** On Windows, Monaco would otherwise end new lines with `\r\n`, unlike the text box. */
  function keepLineEnds() {
    model.setEOL(editor.EndOfLineSequence.LF);
  }

  function pickAtCursor() {
    const place = code.getPosition();
    if (place) onPick(linesOf(current).offsetOf(place));
  }

  function rangeOf({ start, end }: Cursor): Range {
    const { placeOf } = linesOf(current);
    return Range.fromPositions(placeOf(start), placeOf(end));
  }

  code.onDidChangeModelContent(() => {
    if (isReplacing) return;
    current = model.getValue();
    onEdit(current);
  });
  code.onDidChangeCursorPosition(({ source: cause, reason }) => {
    // `Explicit` leaves out typing and changes by the program. Clicks are handled below.
    const isMove = reason === editor.CursorChangeReason.Explicit;
    if (isMove && cause !== 'mouse') pickAtCursor();
  });
  // The list of completions can have the focus too, so Tab would stop there first.
  code.onKeyDown(({ keyCode }) => {
    if (keyCode === KeyCode.Tab) code.trigger('tab', 'hideSuggestWidget', null);
  });
  // Not the cursor event: clicking where the cursor already is must trace that place again.
  code.onMouseUp(({ target, event }) => {
    const { CONTENT_TEXT, CONTENT_EMPTY } = editor.MouseTargetType;
    const isInCode = target.type === CONTENT_TEXT || target.type === CONTENT_EMPTY;
    if (isInCode && event.leftButton) pickAtCursor();
  });

  return {
    /** For changes that did not come from this editor. Those that did are already in it. */
    setSource(newSource: string) {
      if (newSource === current) return;
      current = newSource;
      isReplacing = true;
      model.setValue(newSource);
      keepLineEnds();
      isReplacing = false;
    },

    setProblems(problems: readonly Diagnostic[], language: Language) {
      editor.setModelMarkers(model, LANGUAGE, toMarkers(problems, current, language));
    },

    /** Highlights the traced code. This moves neither the cursor nor the focus. */
    highlight(span: Span | null) {
      if (!span) {
        tracedCode.clear();
        return;
      }
      const range = rangeOf(span);
      tracedCode.set([
        { range, options: { className: 'traced-code', linesDecorationsClassName: 'traced-line' } },
      ]);
      // With the focus here, the user picked this in the code and is already looking at it.
      if (!code.hasTextFocus()) code.revealRangeInCenterIfOutsideViewport(range);
    },

    setLabel: (ariaLabel: string) => code.updateOptions({ ariaLabel }),
    setDark: (isDark: boolean) => editor.setTheme(isDark ? 'jugnu-dark' : 'jugnu-light'),
    focus: () => code.focus(),

    /** Goes on where the user was in the text box. */
    continueAt(cursor: Cursor) {
      code.setSelection(rangeOf(cursor));
      code.focus();
      code.revealPositionInCenterIfOutsideViewport(rangeOf(cursor).getEndPosition());
    },

    close() {
      code.dispose();
      model.dispose();
    },
  };
}

function defineLanguage() {
  languages.register({ id: LANGUAGE });
  languages.setLanguageConfiguration(LANGUAGE, {
    comments: { lineComment: '//', blockComment: ['/*', '*/'] },
    brackets: [
      ['{', '}'],
      ['[', ']'],
      ['(', ')'],
    ],
    autoClosingPairs: [
      { open: '{', close: '}', notIn: ['string', 'comment'] },
      { open: '[', close: ']', notIn: ['string', 'comment'] },
      { open: '(', close: ')', notIn: ['string', 'comment'] },
      { open: '"', close: '"', notIn: ['string', 'comment'] },
    ],
  });
  languages.setTokensProvider(LANGUAGE, {
    getInitialState: () => new LineState(false),
    tokenize(line, state) {
      const startsInComment = state instanceof LineState && state.isInComment;
      const { pieces, endsInComment } = highlightLine(line, startsInComment);
      return { tokens: pieces, endState: new LineState(endsInComment) };
    },
  });
  languages.registerCompletionItemProvider(LANGUAGE, {
    provideCompletionItems(model, place) {
      const { startColumn, endColumn } = model.getWordUntilPosition(place);
      const range = new Range(place.lineNumber, startColumn, place.lineNumber, endColumn);
      const suggestions = keywordCompletions.map(({ label, otherSpellings, filterText }) => ({
        label,
        detail: otherSpellings,
        filterText,
        insertText: label,
        kind: languages.CompletionItemKind.Keyword,
        range,
      }));
      return { suggestions };
    },
  });
}

/** What Monaco has to remember from one line to the next. */
class LineState implements languages.IState {
  readonly isInComment: boolean;
  constructor(isInComment: boolean) {
    this.isInComment = isInComment;
  }
  clone(): LineState {
    return this; // it never changes
  }
  equals(other: languages.IState): boolean {
    return other instanceof LineState && other.isInComment === this.isInComment;
  }
}
