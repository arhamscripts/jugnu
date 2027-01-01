import type { ReactNode } from 'react';
import type { Language } from '../../compiler/diagnostics/catalog';
import type { CompileResult } from '../../compiler/index';
import { CodePanel } from '../code/CodePanel';
import { IRPanel } from '../ir/IRPanel';
import { texts } from '../language/language';
import { MeaningPanel } from '../meaning/MeaningPanel';
import { OptimizePanel } from '../optimize/OptimizePanel';
import type { Tab } from '../tabs/Tabs';
import { TokensPanel } from '../tokens/TokensPanel';
import { TreePanel } from '../tree/TreePanel';
import { PhasePanel } from './PhasePanel';
import { formatTime, phaseStatus, type PhaseId } from './phaseStatus';

const TEXTS = texts(
  {
    notCompiled: 'Natija dekhne ke liye Compile dabayein.',
    stopped: 'Ye phase nahi chala, kyun ke code mein errors hain. Problems dekhein.',
    about: {
      tokens: 'Lexer code ko chhote tukron (tokens) mein torta hai aur har keyword ki asal spelling pehchanta hai.',
      tree: 'Parser tokens ko grammar ke mutabiq ek darakht (tree) mein jorta hai. Ghalat statements is mein shamil nahi hote.',
      meaning: 'Ye phase har expression ki type maloom karta hai aur dekhta hai ke code ka koi matlab banta hai.',
      ir: 'Yahan tree ek seedhi list ban jata hai. Har line sirf ek kaam karti hai, aur t1 jaise naam beech ke natije rakhte hain.',
      optimize: 'Optimizer code ko behtar banata hai, lekin program ka output kabhi nahi badalta.',
      code: 'Aakhir mein IR se do cheezein banti hain: Jugnu VM ke liye bytecode, aur browser ke liye WebAssembly. Dono ka natija ek jaisa hota hai.',
    },
  },
  {
    notCompiled: 'Press Compile to see the result.',
    stopped: 'This phase did not run, because the code has errors. See Problems.',
    about: {
      tokens: 'The lexer splits the code into small pieces (tokens) and works out which keyword each spelling means.',
      tree: 'The parser joins the tokens into a tree that follows the grammar. Statements with mistakes are left out.',
      meaning: 'This phase works out the type of every expression and checks that the code makes sense.',
      ir: 'Here the tree becomes a flat list. Every line does just one thing, and names such as t1 hold the results in between.',
      optimize: 'The optimizer improves the code, but never changes what the program prints.',
      code: 'Finally, the IR becomes two things: bytecode for the Jugnu VM, and WebAssembly for the browser. Both give the same result.',
    },
  },
);

/** Why a phase has nothing to show. */
export function missingText(result: CompileResult | null, language: Language): string {
  return result ? TEXTS[language].stopped : TEXTS[language].notCompiled;
}

/** The tab of every phase, for the result of the last compile. */
export function phaseTabs(result: CompileResult | null, language: Language): Tab<PhaseId>[] {
  const status = phaseStatus(result);
  const missing = missingText(result, language);
  const { about } = TEXTS[language];

  const tab = (id: PhaseId, label: string, content: ReactNode) => {
    const time = result?.times[id];
    return {
      id,
      label,
      status: status[id],
      time: time === undefined ? undefined : formatTime(time),
      content: (
        <PhasePanel about={about[id]} missing={content ? null : missing}>
          {content}
        </PhasePanel>
      ),
    };
  };

  return [
    tab('tokens', 'Tokens', result && <TokensPanel tokens={result.lexed.tokens} />),
    tab('tree', 'Tree', result && <TreePanel program={result.parsed.program} />),
    tab(
      'meaning',
      'Meaning',
      result?.semantic && (
        <MeaningPanel
          source={result.source}
          program={result.parsed.program}
          semantic={result.semantic}
        />
      ),
    ),
    tab(
      'ir',
      'IR',
      result?.semantic && result.ir && (
        <IRPanel ir={result.ir} symbols={result.semantic.symbols} />
      ),
    ),
    tab(
      'optimize',
      'Optimize',
      result?.semantic && result.ir && result.optimized && (
        <OptimizePanel
          before={result.ir}
          result={result.optimized}
          symbols={result.semantic.symbols}
        />
      ),
    ),
    tab(
      'code',
      'Code',
      result?.bytecode && (
        <CodePanel bytecode={result.bytecode} wat={result.wasm?.wat ?? null} />
      ),
    ),
  ];
}
