import { describe, expect, it } from 'vitest';
import { keywords } from '../../compiler/lexer/keywords';
import { highlightLine } from './highlight';

/** The coloured pieces as [text, colour name], without the spaces. */
function colours(line: string, startsInComment = false): [string, string][] {
  const { pieces } = highlightLine(line, startsInComment);
  return pieces
    .map(({ startIndex, scopes }, index): [string, string] => [
      line.slice(startIndex, pieces[index + 1]?.startIndex),
      scopes,
    ])
    .filter(([text, scopes]) => text !== '' && scopes !== '');
}

describe('highlighting', () => {
  it.each([...keywords.keys()])('colours the keyword %s', (spelling) => {
    expect(colours(spelling)).toEqual([[spelling, 'keyword']]);
  });

  it.each(['or', 'bolox', 'Rakho', 'toString'])('does not colour the name %s', (name) => {
    expect(colours(name)).toEqual([[name, 'identifier']]);
  });

  it('colours a whole statement', () => {
    expect(colours('  rkho x = 2.5 + 10; // total')).toEqual([
      ['rkho', 'keyword'],
      ['x', 'identifier'],
      ['=', 'operator'],
      ['2.5', 'number'],
      ['+', 'operator'],
      ['10', 'number'],
      [';', 'punctuation'],
      ['// total', 'comment'],
    ]);
  });

  it('colours the escapes in a text', () => {
    expect(colours(String.raw`"a\n\\" x`)).toEqual([
      ['"a', 'string'],
      [String.raw`\n`, 'string.escape'],
      [String.raw`\\`, 'string.escape'],
      ['"', 'string'],
      ['x', 'identifier'],
    ]);
  });

  it('does not find a comment in a text, or a text in a comment', () => {
    expect(colours('"// no"')).toEqual([['"// no"', 'string']]);
    expect(colours('/* "no" */ 1')).toEqual([
      ['/* "no" */ ', 'comment'],
      ['1', 'number'],
    ]);
  });

  it('follows a block comment over several lines', () => {
    expect(colours('1 /* a')).toEqual([
      ['1', 'number'],
      ['/* a', 'comment'],
    ]);
    expect(highlightLine('1 /* a', false).endsInComment).toBe(true);
    expect(highlightLine('rakho "', true)).toEqual({
      pieces: [{ startIndex: 0, scopes: 'comment' }],
      endsInComment: true,
    });
    expect(colours('b */ agar', true)).toEqual([
      ['b */', 'comment'],
      ['agar', 'keyword'],
    ]);
    expect(highlightLine('b */ agar', true).endsInComment).toBe(false);
  });

  it('keeps going after a mistake', () => {
    expect(colours('12abc @ "open')).toEqual([
      ['12abc', 'invalid'],
      ['@', 'invalid'],
      ['"open', 'string'],
    ]);
  });

  it('has nothing to colour in an empty line', () => {
    expect(highlightLine('', false)).toEqual({ pieces: [], endsInComment: false });
  });
});
