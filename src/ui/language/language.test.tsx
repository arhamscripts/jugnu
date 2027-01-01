import { expect, it } from 'vitest';
import { textOf } from '../../../tests/support/markup';
import { compile } from '../../compiler/index';
import { phaseTabs } from '../phases/phaseTabs';
import { ProblemsPanel } from '../problems/ProblemsPanel';
import { Tabs } from '../tabs/Tabs';
import { TokensPanel } from '../tokens/TokensPanel';
import { LanguageContext } from './language';

const result = compile('bolo(2 + );');

it('shows error messages in the language of the page', () => {
  const panel = <ProblemsPanel diagnostics={result.diagnostics} />;
  expect(textOf(panel)).toContain('Yahan koi value hona chahiye tha');
  expect(textOf(<LanguageContext value="en">{panel}</LanguageContext>)).toMatch(/Line 1: .*a value/);
});

it('shows the phases in the language of the page', () => {
  const show = (language: 'ur' | 'en') =>
    textOf(
      <LanguageContext value={language}>
        <Tabs
          label="phases"
          tabs={phaseTabs(result, language)}
          selected="ir"
          onSelect={() => undefined}
        />
      </LanguageContext>,
    );
  expect(show('ur')).toContain('ho gaya');
  expect(show('ur')).toContain('Ye phase nahi chala');
  expect(show('en')).toContain('done');
  expect(show('en')).toContain('What does this phase do?');
  expect(show('en')).toContain('This phase did not run');
  expect(show('en')).not.toMatch(/phase nahi|ho gaya|intezar/);
});

it('shows the headings of Tokens in the language of the page', () => {
  const panel = <TokensPanel tokens={result.lexed.tokens} />;
  expect(textOf(panel)).toContain('Likha hua');
  expect(textOf(<LanguageContext value="en">{panel}</LanguageContext>)).toContain('As typed');
});
