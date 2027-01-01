import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { CompileResult } from '../compiler/index';
import type { Backend, Job } from '../worker/execute';
import { runProgram } from '../worker/runProgram';
import { CodePanel } from './code/CodePanel';
import { compileSafely } from './compileSafely';
import { IRPanel } from './ir/IRPanel';
import { MeaningPanel } from './meaning/MeaningPanel';
import { OptimizePanel } from './optimize/OptimizePanel';
import { OutputPanel, type Run } from './output/OutputPanel';
import { PhasePanel } from './phases/PhasePanel';
import { phaseStatus, type PhaseId } from './phases/phaseStatus';
import { ProblemsPanel } from './problems/ProblemsPanel';
import { SymbolsPanel } from './symbols/SymbolsPanel';
import { Tabs, type Tab } from './tabs/Tabs';
import { TokensPanel } from './tokens/TokensPanel';
import { TreePanel } from './tree/TreePanel';

type ResultTab = 'output' | 'problems' | 'symbols';

const SAMPLE = `// Factorial ka program
scene factorial(n: number): number {
  agar (n <= 1) { yelo 1; }
  yelo n * factorial(n - 1);
}

rakho x: number = factorial(5);
bolo("Jawab:", x);
`;

const NOT_COMPILED = 'Natija dekhne ke liye Compile dabayein.';
const STOPPED_BY_ERRORS = 'Ye phase nahi chala, kyun ke code mein errors hain. Problems dekhein.';

export function App() {
  const [source, setSource] = useState(SAMPLE);
  const [result, setResult] = useState<CompileResult | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const [backend, setBackend] = useState<Backend>('vm');
  const [phase, setPhase] = useState<PhaseId>('tokens');
  const [resultTab, setResultTab] = useState<ResultTab>('output');

  const stopProgram = useRef<(() => void) | null>(null);
  const isRunning = run?.status === 'running';

  function stop() {
    stopProgram.current?.();
    stopProgram.current = null;
  }
  useEffect(() => stop, []); // a program must not outlive the page that shows it

  function edit(newSource: string) {
    stop();
    setSource(newSource);
    // The panels describe the old code now, so clear them instead of showing something wrong.
    setResult(null);
    setRun(null);
  }

  function compileSource(): CompileResult | null {
    stop();
    const compiled = compileSafely(source);
    setResult(compiled);
    setRun(compiled ? null : { status: 'crashed', output: '', error: null });
    if (!compiled) setResultTab('output');
    else if (compiled.diagnostics.length > 0) setResultTab('problems');
    return compiled;
  }

  function startOrStop() {
    if (isRunning) {
      stop();
      setRun({ ...run, status: 'ended' });
      return;
    }
    const { bytecode, wasm } = compileSource() ?? {};
    if (!bytecode) return;
    if (backend === 'wasm' && !wasm) {
      setRun({ status: 'vm-only', output: '', error: null });
      setResultTab('output');
      return;
    }
    const job: Job =
      backend === 'wasm' && wasm
        ? { backend, program: wasm.program }
        : { backend: 'vm', program: bytecode };
    setRun({ status: 'running', output: '', error: null });
    setResultTab('output');
    const update = (change: (run: Run) => Run) => setRun((current) => current && change(current));
    stopProgram.current = runProgram(job, {
      onOutput: (text) => update((current) => ({ ...current, output: current.output + text })),
      onEnd: (error) => update((current) => ({ ...current, status: 'ended', error })),
      onCrash: () => update((current) => ({ ...current, status: 'crashed' })),
    });
  }

  const problems = result && [...result.diagnostics, ...(run?.error ? [run.error] : [])];

  return (
    <div className="app">
      <header>
        <h1>Jugnu</h1>
        <button type="button" onClick={compileSource}>
          Compile
        </button>
        <button type="button" className="primary" onClick={startOrStop}>
          {isRunning ? 'Stop' : 'Run'}
        </button>
        <label className="backend">
          Kis par chalana hai?
          <select
            value={backend}
            disabled={isRunning}
            onChange={(event) => setBackend(event.target.value as Backend)}
          >
            <option value="vm">VM</option>
            <option value="wasm">WebAssembly</option>
          </select>
        </label>
      </header>
      <main>
        <div className="editor">
          <label htmlFor="source">Code</label>
          <textarea
            id="source"
            value={source}
            onChange={(event) => edit(event.target.value)}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
          />
        </div>
        <Tabs label="Compiler phases" tabs={phaseTabs(result)} selected={phase} onSelect={setPhase} />
        <div className="results">
          <Tabs
            label="Results"
            selected={resultTab}
            onSelect={setResultTab}
            tabs={[
              { id: 'output', label: 'Output', content: <OutputPanel run={run} /> },
              {
                id: 'problems',
                label: problems ? `Problems (${problems.length})` : 'Problems',
                content: <ProblemsPanel diagnostics={problems} />,
              },
              {
                id: 'symbols',
                label: 'Symbols',
                content: (
                  <SymbolsPanel semantic={result?.semantic ?? null} missing={missingText(result)} />
                ),
              },
            ]}
          />
        </div>
      </main>
    </div>
  );
}

/** Why a phase has nothing to show. */
function missingText(result: CompileResult | null): string {
  return result ? STOPPED_BY_ERRORS : NOT_COMPILED;
}

function phaseTabs(result: CompileResult | null): Tab<PhaseId>[] {
  const status = phaseStatus(result);
  const missing = missingText(result);

  const tab = (id: PhaseId, label: string, about: string, content: ReactNode) => ({
    id,
    label,
    status: status[id],
    content: (
      <PhasePanel about={about} missing={content ? null : missing}>
        {content}
      </PhasePanel>
    ),
  });

  return [
    tab(
      'tokens',
      'Tokens',
      'Lexer code ko chhote tukron (tokens) mein torta hai aur har keyword ki asal spelling pehchanta hai.',
      result && <TokensPanel tokens={result.lexed.tokens} />,
    ),
    tab(
      'tree',
      'Tree',
      'Parser tokens ko grammar ke mutabiq ek darakht (tree) mein jorta hai. Ghalat statements is mein shamil nahi hote.',
      result && <TreePanel program={result.parsed.program} />,
    ),
    tab(
      'meaning',
      'Meaning',
      'Ye phase har expression ki type maloom karta hai aur dekhta hai ke code ka koi matlab banta hai.',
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
      'Yahan tree ek seedhi list ban jata hai. Har line sirf ek kaam karti hai, aur t1 jaise naam beech ke natije rakhte hain.',
      result?.semantic && result.ir && (
        <IRPanel ir={result.ir} symbols={result.semantic.symbols} />
      ),
    ),
    tab(
      'optimize',
      'Optimize',
      'Optimizer code ko behtar banata hai, lekin program ka output kabhi nahi badalta.',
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
      'Aakhir mein IR se do cheezein banti hain: Jugnu VM ke liye bytecode, aur browser ke liye WebAssembly. Dono ka natija ek jaisa hota hai.',
      result?.bytecode && (
        <CodePanel bytecode={result.bytecode} wat={result.wasm?.wat ?? null} />
      ),
    ),
  ];
}
