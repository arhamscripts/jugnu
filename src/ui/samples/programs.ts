import { SAMPLES } from './samples';

/**
 * The programs the user can switch between: the samples, and the user's own. A changed sample
 * becomes a new program of the user, so picking a sample never throws away anyone's work.
 */
export interface Programs {
  current: string; // the id of a sample, or `own-0` for the first program in `own`
  own: readonly string[];
}

export const FIRST_PROGRAMS: Programs = { current: 'factorial', own: [] };

const OWN = 'own-';
const ownIndex = (id: string) => (id.startsWith(OWN) ? Number(id.slice(OWN.length)) : null);
export const ownId = (index: number) => `${OWN}${index}`;

export function sourceOf({ current, own }: Programs): string {
  const index = ownIndex(current);
  const source =
    index === null ? SAMPLES.find(({ id }) => id === current)?.source : own.at(index);
  if (source === undefined) throw new Error(`There is no program ${current}`);
  return source;
}

export function editProgram(programs: Programs, source: string): Programs {
  const { current, own } = programs;
  if (source === sourceOf(programs)) return programs;
  const index = ownIndex(current);
  if (index === null) return { current: ownId(own.length), own: [...own, source] };
  return { current, own: own.with(index, source) };
}
