import { notBuiltYet } from '../compiler/shared/bug';
import type { BaseType } from '../compiler/shared/types';

/**
 * A value in a running program. It carries its Jugnu type because JavaScript stores the
 * `number` 4 and the `decimal` 4.0 the same way, but they print differently.
 */
export interface Value {
  type: BaseType;
  value: number | string | boolean;
}

/** The one place that turns a value into text, so both backends print the same (SPEC 5.7). */
export function formatValue({ type, value }: Value): string {
  switch (type) {
    case 'number':
      return String(value);
    case 'decimal':
    case 'text':
    case 'yesno':
      return notBuiltYet(`printing ${type}`);
  }
}
