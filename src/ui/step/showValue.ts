import { formatBytecode, type BytecodeInstr } from '../../compiler/codegen/vm/bytecode';
import type { Language } from '../../compiler/diagnostics/catalog';
import { formatValue, type BaseValue, type Value } from '../../runtime/value';
import { texts } from '../language/language';

export const MAX_CHARACTERS = 200; // SPEC section 9.2
export const MAX_ELEMENTS = 100;

const HIDDEN = texts(
  {
    characters: (count: number) => `(mazeed ${count} characters)`,
    elements: (count: number) => `(mazeed ${count} values)`,
  },
  {
    characters: (count) => `(${count} more characters)`,
    elements: (count) => `(${count} more values)`,
  },
);

/**
 * A value as the step view shows it. It cuts before it formats, because an array can have a
 * million elements and this runs again after every step.
 */
export function showValue(value: Value, language: Language): string {
  if (value.type !== 'array') return showBase(value, language);
  const shown = value.items.slice(0, MAX_ELEMENTS).map((item) => showBase(item, language));
  const hidden = value.items.length - shown.length;
  if (hidden === 0) return `[${shown.join(', ')}]`;
  return `[${shown.join(', ')}, …] ${HIDDEN[language].elements(hidden)}`;
}

/** A literal can be as long as the program, so it is cut like any other value. */
export function showInstr(instr: BytecodeInstr, language: Language): string {
  return instr.op === 'PUSH' ? `PUSH ${showValue(instr.value, language)}` : formatBytecode(instr);
}

function showBase(value: BaseValue, language: Language): string {
  if (value.type !== 'text') return formatValue(value);
  // Quotes tell the text "5" from the number 5, and show line ends and spaces.
  const shown = firstCharacters(value.value);
  const hidden = value.value.length - shown.length;
  const quoted = JSON.stringify(shown);
  return hidden === 0 ? quoted : `${quoted}… ${HIDDEN[language].characters(hidden)}`;
}

function firstCharacters(text: string): string {
  const cut = text.slice(0, MAX_CHARACTERS);
  // An emoji is two UTF-16 units. Half of one would show as a code such as \ud83d.
  return cut.length < text.length && /[\ud800-\udbff]$/.test(cut) ? cut.slice(0, -1) : cut;
}
