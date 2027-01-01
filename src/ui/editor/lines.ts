/** A place in the editor. Both numbers begin at 1, as in Monaco. */
export interface Place {
  lineNumber: number;
  column: number;
}

interface Lines {
  placeOf: (offset: number) => Place;
  offsetOf: (place: Place) => number;
}

/**
 * Translates between offsets in the source, which the compiler uses, and lines and columns,
 * which Monaco uses.
 *
 * Monaco's own functions count in its copy of the text, where every line ends in one `\n`. So
 * with `\r\n` in the source, they would be one character further off on every line.
 */
export function linesOf(source: string): Lines {
  const lines: { start: number; end: number }[] = []; // `end` is before the line break
  let start = 0;
  // Monaco also begins a new line after a single `\r`. To the compiler that is only a space, but
  // here it matters where Monaco puts things.
  for (const { index, 0: lineBreak } of source.matchAll(/\r\n|\r|\n/g)) {
    lines.push({ start, end: index });
    start = index + lineBreak.length;
  }
  lines.push({ start, end: source.length });

  return {
    placeOf(offset) {
      const index = Math.max(
        lines.findLastIndex((line) => line.start <= offset),
        0,
      );
      const line = lines[index];
      const inLine = Math.min(Math.max(offset, line.start), line.end);
      return { lineNumber: index + 1, column: inLine - line.start + 1 };
    },

    offsetOf({ lineNumber, column }) {
      const line = lines[Math.min(lineNumber, lines.length) - 1];
      return Math.min(line.start + column - 1, line.end);
    },
  };
}
