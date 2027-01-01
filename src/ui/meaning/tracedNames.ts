import type { SemanticResult, Span, SymbolId } from '../../compiler/shared/types';
import type { Trace } from '../../compiler/trace/types';

export function isInside(inner: Span, outer: Span): boolean {
  return outer.start <= inner.start && inner.end <= outer.end;
}

/**
 * The names that belong to the traced item. If the item is one name's own, such as a
 * declaration or a call, that is only this name. If not, it is every name used in the item.
 * Otherwise tracing a function would also mark all the variables in it.
 */
export function tracedNames(semantic: SemanticResult, trace: Trace | null): Set<SymbolId> {
  if (!trace) return new Set();
  const own = semantic.bindings.get(trace.node);
  if (own !== undefined) return new Set([own]);
  const isUsedHere = (span: Span) => isInside(span, trace.span);
  return new Set(
    semantic.symbols
      .filter(
        ({ declaredAt, references }) =>
          (declaredAt !== null && isUsedHere(declaredAt)) || references.some(isUsedHere),
      )
      .map(({ id }) => id),
  );
}
