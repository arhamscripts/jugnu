import type { BaseType } from '../compiler/shared/types';

/**
 * A value in a running program. It carries its Jugnu type because JavaScript stores the
 * `number` 4 and the `decimal` 4.0 the same way, but they print differently.
 */
export type BaseValue =
  | { type: 'number' | 'decimal'; value: number }
  | { type: 'text'; value: string }
  | { type: 'yesno'; value: boolean };

/** Copying this object's reference, and not its items, is what passes arrays by reference. */
export interface ArrayValue {
  type: 'array';
  items: BaseValue[];
}

export type Value = BaseValue | ArrayValue;

/** Joins a type and a value that are stored separately, as they are in the IR. */
export function makeValue(type: BaseType, value: number | string | boolean): BaseValue {
  if ((type === 'number' || type === 'decimal') && typeof value === 'number') return { type, value };
  if (type === 'text' && typeof value === 'string') return { type, value };
  if (type === 'yesno' && typeof value === 'boolean') return { type, value };
  throw new Error(`Compiler bug: ${typeof value} is not a ${type}`);
}

/** The one place that turns a value into text, so both backends print the same (SPEC 5.7). */
export function formatValue(value: BaseValue): string {
  switch (value.type) {
    case 'number':
      return String(value.value);
    case 'decimal': {
      const text = String(value.value);
      return /^-?\d+$/.test(text) ? `${text}.0` : text;
    }
    case 'text':
      return value.value;
    case 'yesno':
      return value.value ? 'sahi' : 'galat';
  }
}
