import type { Limits } from './limits';
import { formatValue, type BaseValue } from './value';

const EXTRA_UNITS_PER_TEXT = 16; // so that endless tiny texts reach the limit too

/**
 * Makes every new text in a running program, and counts them (SPEC section 7.7). Both backends
 * use this class, so they always stop at the same text. A null result means E509.
 */
export class TextBudget {
  private usedUnits = 0;

  constructor(private readonly limits: Pick<Limits, 'textLength' | 'textUnits'>) {}

  join(left: string, right: string): string | null {
    // Checked before joining, because JavaScript itself throws if a string gets too long.
    return this.take(left.length + right.length) ? left + right : null;
  }

  /** `text(x)` */
  convert(value: BaseValue): string | null {
    const text = formatValue(value);
    return this.take(text.length) ? text : null;
  }

  private take(length: number): boolean {
    const cost = length + EXTRA_UNITS_PER_TEXT;
    if (length > this.limits.textLength) return false;
    if (this.usedUnits + cost > this.limits.textUnits) return false;
    this.usedUnits += cost;
    return true;
  }
}
