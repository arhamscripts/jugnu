import type { Scope } from '../../compiler/shared/types';

/** A name for a scope that is the same in every panel, such as `block 3`. */
export function scopeName({ id, kind }: Scope): string {
  return kind === 'global' ? kind : `${kind} ${id}`;
}
