import type { Type } from '../shared/types';

/** Writes a type the way it looks in Jugnu code. A function that returns nothing is `khali`. */
export function formatType(type: Type): string {
  switch (type.kind) {
    case 'base':
      return type.name;
    case 'array':
      return `${type.element}[]`;
    case 'void':
      return 'khali';
  }
}
