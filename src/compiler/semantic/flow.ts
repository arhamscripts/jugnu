import type { Block, If, Stmt } from '../shared/types';

/**
 * Whether a statement always returns from the function (SPEC section 5.5). Loops never count,
 * because their body may run zero times.
 */
export function alwaysReturns(statement: Stmt): boolean {
  return alwaysEndsWith(statement, (kind) => kind === 'Return');
}

/** Whether the code right after a statement can never run. */
export function neverContinues(statement: Stmt): boolean {
  return alwaysEndsWith(
    statement,
    (kind) => kind === 'Return' || kind === 'Break' || kind === 'Continue',
  );
}

function alwaysEndsWith(statement: Stmt, isEnding: (kind: Stmt['kind']) => boolean): boolean {
  const every = (branches: (Block | If)[]) =>
    branches.every((branch) => alwaysEndsWith(branch, isEnding));

  if (statement.kind === 'Block') {
    return statement.body.some((inner) => alwaysEndsWith(inner, isEnding));
  }
  if (statement.kind === 'If') {
    return statement.else !== null && every([statement.then, statement.else]);
  }
  return isEnding(statement.kind);
}
