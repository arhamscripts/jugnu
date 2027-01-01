import { createContext, useContext } from 'react';
import type { Selection, Trace } from '../../compiler/trace/types';

export interface TraceState {
  trace: Trace | null; // what to highlight
  select: (selection: Selection | null) => void; // null highlights nothing
}

export const TraceContext = createContext<TraceState>({ trace: null, select: () => undefined });

/** What every panel uses to highlight the traced item, and to trace another one. */
export function useTrace(): TraceState {
  return useContext(TraceContext);
}
