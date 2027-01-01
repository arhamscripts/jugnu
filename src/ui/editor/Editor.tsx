import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { Diagnostic } from '../../compiler/shared/types';
import './editor.css';
import { MonacoBox } from './MonacoBox';
import type { Cursor, openMonaco } from './openMonaco';
import { TextBox } from './TextBox';
import { usesTextBoxOnly } from './textBoxOnly';

interface Props {
  source: string;
  onEdit: (source: string) => void;
  /** What to underline. Null until the current code has been compiled. */
  problems: readonly Diagnostic[] | null;
}

interface Loaded {
  open: typeof openMonaco;
  cursor: Cursor | null; // null if the user was not typing
}

/** The code. A plain text box until Monaco has loaded, and for good if it cannot be used. */
export function Editor({ source, onEdit, problems }: Props) {
  const [monaco, setMonaco] = useState<Loaded | null>(null);
  const textBox = useRef<HTMLTextAreaElement>(null);
  const isComposing = useRef(false);
  const monacoBox = useRef<{ focus: () => void }>(null);

  useEffect(() => {
    if (usesTextBoxOnly((query) => window.matchMedia(query))) return;
    let isGone = false;
    async function load() {
      const { openMonaco: open } = await import('./openMonaco');
      // Replacing the box in the middle of a character, such as an accented letter, would lose it.
      while (isComposing.current) await new Promise((resolve) => setTimeout(resolve, 100));
      if (isGone) return;
      // At once, because a key pressed between reading the cursor and the switch would move it.
      flushSync(() => setMonaco({ open, cursor: cursorIn(textBox.current) }));
    }
    load().catch(keepTextBox);
    return () => {
      isGone = true;
    };
  }, []);

  function keepTextBox(error: unknown) {
    console.error('Monaco could not be loaded, so the text box stays.', error);
    setMonaco(null);
  }

  return (
    <div className="editor">
      {/* Monaco has no form field that a label could belong to, so a click has to do it. */}
      <label htmlFor="source" onClick={() => monacoBox.current?.focus()}>
        Code
      </label>
      {monaco ? (
        <MonacoBox
          {...monaco}
          ref={monacoBox}
          source={source}
          onEdit={onEdit}
          problems={problems}
          onFail={keepTextBox}
        />
      ) : (
        <TextBox
          ref={textBox}
          source={source}
          onEdit={onEdit}
          onComposing={(isOn) => {
            isComposing.current = isOn;
          }}
        />
      )}
    </div>
  );
}

function cursorIn(box: HTMLTextAreaElement | null): Cursor | null {
  if (!box || document.activeElement !== box) return null;
  return { start: box.selectionStart, end: box.selectionEnd };
}
