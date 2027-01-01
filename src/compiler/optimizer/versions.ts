import { placeKey } from '../ir/operands';
import type { Dest, Operand } from '../shared/types';

/**
 * Counts how often each variable and temp has been written in a block. Something remembered
 * about `x` is out of date once the version of `x` has changed.
 */
export class Versions {
  private readonly versions = new Map<string, number>();

  of(operand: Operand): number {
    return operand.kind === 'const' ? 0 : (this.versions.get(placeKey(operand)) ?? 0);
  }

  written(place: Dest): void {
    this.versions.set(placeKey(place), this.of(place) + 1);
  }
}
