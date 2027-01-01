import type { Binary, BaseType, Cast, Type, TypeNode } from '../shared/types';

export const NUMBER: Type = { kind: 'base', name: 'number' };
export const DECIMAL: Type = { kind: 'base', name: 'decimal' };
export const TEXT: Type = { kind: 'base', name: 'text' };
export const YESNO: Type = { kind: 'base', name: 'yesno' };
export const VOID: Type = { kind: 'void' };

/** The type that a written type such as `number[]` stands for. */
export function typeFromNode({ base, isArray }: TypeNode): Type {
  return isArray ? { kind: 'array', element: base } : { kind: 'base', name: base };
}

export function isSameType(a: Type, b: Type): boolean {
  if (a.kind === 'base' && b.kind === 'base') return a.name === b.name;
  if (a.kind === 'array' && b.kind === 'array') return a.element === b.element;
  return a.kind === 'void' && b.kind === 'void';
}

export function isBase(type: Type, ...names: BaseType[]): boolean {
  return type.kind === 'base' && names.includes(type.name);
}

export const isNumeric = (type: Type) => isBase(type, 'number', 'decimal');

/** The result type of an operator (SPEC section 5.2), or null if it does not allow the types. */
export function binaryResult(operator: Binary['operator'], left: Type, right: Type): Type | null {
  const bothNumbers = isBase(left, 'number') && isBase(right, 'number');
  const bothNumeric = isNumeric(left) && isNumeric(right);
  switch (operator) {
    case '+':
      if (isBase(left, 'text') && isBase(right, 'text')) return TEXT;
      return arithmeticResult(bothNumbers, bothNumeric);
    case '-':
    case '*':
    case '/':
      return arithmeticResult(bothNumbers, bothNumeric);
    case '%':
      return bothNumbers ? NUMBER : null;
    case '<':
    case '<=':
    case '>':
    case '>=':
      return bothNumeric ? YESNO : null;
    case '==':
    case '!=': {
      const sameBase = left.kind === 'base' && right.kind === 'base' && left.name === right.name;
      return sameBase || bothNumeric ? YESNO : null;
    }
  }
}

function arithmeticResult(bothNumbers: boolean, bothNumeric: boolean): Type | null {
  if (bothNumbers) return NUMBER;
  return bothNumeric ? DECIMAL : null;
}

/** Whether `to(value)` is allowed (SPEC section 5.3). */
export function canCast(from: Type, to: Cast['to']): boolean {
  return to === 'text' ? from.kind === 'base' : isNumeric(from);
}
