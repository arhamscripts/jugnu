import type { Ref } from 'react';
import { useTrace } from '../trace/traceContext';
import { movesCursor } from './cursorKeys';

interface Props {
  source: string;
  onEdit: (source: string) => void;
  /** The user began or finished a character that takes several keys. */
  onComposing: (isComposing: boolean) => void;
  ref: Ref<HTMLTextAreaElement>;
}

/**
 * The plain editor. It can trace the code at its cursor, but it cannot highlight the traced
 * code: a text box can only show a selection, and that would take the cursor and the focus away.
 */
export function TextBox({ source, onEdit, onComposing, ref }: Props) {
  const { select } = useTrace();
  const pickAtCursor = ({ selectionStart }: HTMLTextAreaElement) =>
    select({ kind: 'source', offset: selectionStart });
  return (
    <textarea
      id="source"
      ref={ref}
      value={source}
      onChange={(event) => onEdit(event.target.value)}
      onClick={(event) => pickAtCursor(event.currentTarget)}
      onKeyUp={(event) => {
        if (movesCursor(event.key)) pickAtCursor(event.currentTarget);
      }}
      onCompositionStart={() => onComposing(true)}
      onCompositionEnd={() => onComposing(false)}
      spellCheck={false}
      autoCapitalize="off"
      autoComplete="off"
    />
  );
}
