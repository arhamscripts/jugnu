import { useEffect, useEffectEvent, useImperativeHandle, useLayoutEffect, useRef } from 'react';
import type { Ref } from 'react';
import type { Diagnostic } from '../../compiler/shared/types';
import { texts, useLanguage, useTexts } from '../language/language';
import { useTheme } from '../theme/theme';
import { useTrace } from '../trace/traceContext';
import type { CodeEditor, Cursor, openMonaco } from './openMonaco';

interface Props {
  open: typeof openMonaco;
  source: string;
  onEdit: (source: string) => void;
  problems: readonly Diagnostic[] | null;
  cursor: Cursor | null; // where the user was typing in the text box
  onFail: (error: unknown) => void;
  ref: Ref<{ focus: () => void }>;
}

const TEXTS = texts({ label: 'Code yahan likhein' }, { label: 'Code editor' });

/** Tells Monaco, which is not made for React, about everything that changes on the page. */
export function MonacoBox({ open, source, onEdit, problems, cursor, onFail, ref }: Props) {
  const { label } = useTexts(TEXTS);
  const language = useLanguage();
  const { trace, select } = useTrace();
  const isDark = useTheme() === 'dark';
  const host = useRef<HTMLDivElement>(null);
  const editor = useRef<CodeEditor>(null);

  // The editor is opened once, but must always call the newest version of these.
  const edit = useEffectEvent(onEdit);
  const pick = useEffectEvent((offset: number) => select({ kind: 'source', offset }));
  const openEditor = useEffectEvent((element: HTMLElement) => {
    try {
      const opened = open(element, { source, label, onEdit: edit, onPick: pick });
      if (cursor) opened.continueAt(cursor);
      return opened;
    } catch (error) {
      onFail(error);
      return null;
    }
  });

  // A layout effect, so that an empty box is never on screen. The order matters: the editor has
  // to exist, and to have the new source, before anything is marked in it.
  useLayoutEffect(() => {
    const opened = host.current && openEditor(host.current);
    editor.current = opened;
    return () => {
      editor.current = null;
      opened?.close();
    };
  }, []);
  useLayoutEffect(() => editor.current?.setDark(isDark), [isDark]);
  useEffect(() => editor.current?.setSource(source), [source]);
  useEffect(() => editor.current?.setLabel(label), [label]);
  useEffect(() => editor.current?.setProblems(problems ?? [], language), [problems, language]);
  useEffect(() => editor.current?.highlight(trace?.span ?? null), [trace]);

  useImperativeHandle(ref, () => ({ focus: () => editor.current?.focus() }), []);

  return <div ref={host} className="monaco-box" />;
}
