import { useMemo, useState, type ReactNode } from 'react';
import type { CompileResult } from '../../compiler/index';
import { link } from '../../compiler/trace/link';
import type { Selection } from '../../compiler/trace/types';
import { TraceContext } from './traceContext';

interface Props {
  result: CompileResult | null;
  children: ReactNode;
}

/** Holds the one selection that all panels share. */
export function TraceProvider({ result, children }: Props) {
  // Kept with its result, because the ids mean something else once the code is compiled again.
  const [selected, setSelected] = useState<{ result: CompileResult; selection: Selection } | null>(
    null,
  );
  const state = useMemo(
    () => ({
      trace: selected && selected.result === result ? link(result, selected.selection) : null,
      select: (selection: Selection | null) =>
        setSelected(result && selection && { result, selection }),
    }),
    [result, selected],
  );
  return <TraceContext value={state}>{children}</TraceContext>;
}
