import { describe, expect, it } from 'vitest';
import { textOf } from '../../../tests/support/markup';
import { compile } from '../../compiler/index';
import { TreePanel } from './TreePanel';

describe('Tree', () => {
  it('Tree shows the nodes in order', () => {
    expect(textOf(<TreePanel program={compile('bol(2 + 3);').parsed.program} />)).toBe(
      'Program Print Binary + IntLit 2 IntLit 3',
    );
  });
});
