import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { textOf } from '../../tests/support/markup';
import { compile } from '../compiler/index';
import { App } from './App';
import { phaseStatus } from './phases/phaseStatus';

const good = compile('bol(2 + 3);');

describe('phaseStatus', () => {
  it('is waiting before the first compile', () => {
    expect(new Set(Object.values(phaseStatus(null)))).toEqual(new Set(['waiting']));
  });

  it('is done for every phase of a correct program', () => {
    expect(new Set(Object.values(phaseStatus(good)))).toEqual(new Set(['done']));
  });

  it('does not show a warning as a failed phase', () => {
    expect(phaseStatus(compile('rakho x = 1;')).meaning).toBe('done');
  });

  it('marks the phase with the error and leaves later phases waiting', () => {
    expect(phaseStatus(compile('bolo(2;'))).toEqual({
      tokens: 'done',
      tree: 'error',
      meaning: 'waiting',
      ir: 'waiting',
      optimize: 'waiting',
      code: 'waiting',
    });
  });
});

it('the page starts with the sample program and nothing compiled', () => {
  const text = textOf(<App />);
  expect(text).toContain('scene factorial(n: number): number');
  expect(text).toContain('Compile dabayein');
  expect(renderToStaticMarkup(<App />)).toContain('<option value="vm" selected="">');
  expect(renderToStaticMarkup(<App />)).toContain('<option value="ur" selected="">');
});
