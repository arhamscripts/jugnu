import type { CompileResult } from '../../compiler/index';
import { texts, useTexts } from '../language/language';

const TEXTS = texts(
  { notCompiled: 'Program ko qadam qadam chalane ke liye Step dabayein.' },
  { notCompiled: 'Press Step to run the program one step at a time.' },
);

/** Member E builds the step view here, on the branch vm/step-view. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function StepPanel(_props: { result: CompileResult | null }) {
  return <p className="note">{useTexts(TEXTS).notCompiled}</p>;
}
