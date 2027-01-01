import type { Limits } from './limits';

/** Collects what a program prints, up to the limits of SPEC section 7.7. Both backends use it. */
export class Printer {
  output = '';
  private lines = 0;

  constructor(private readonly limits: Pick<Limits, 'printedLines' | 'printedUnits'>) {}

  /** Prints one line. If that would pass a limit, prints nothing and returns the args of E508. */
  print(texts: string[]): { limit: string; unit: string } | null {
    const { printedLines, printedUnits } = this.limits;
    if (++this.lines > printedLines) return { limit: String(printedLines), unit: '<lines>' };
    // One more for each text: the space after it, or the line end after the last one.
    const added = texts.reduce((total, text) => total + text.length + 1, 0);
    if (this.output.length + added > printedUnits) {
      return { limit: String(printedUnits), unit: '<characters>' };
    }
    this.output += `${texts.join(' ')}\n`;
    return null;
  }
}
