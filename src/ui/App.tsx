import { useEffect, useRef, useState } from 'react';
import type { Language } from '../compiler/diagnostics/catalog';
import type { CompileResult } from '../compiler/index';
import type { Backend, Job } from '../worker/execute';
import { runProgram } from '../worker/runProgram';
import { compileSafely } from './compileSafely';
import { LanguageContext, texts } from './language/language';
import { OutputPanel, type Run } from './output/OutputPanel';
import type { PhaseId } from './phases/phaseStatus';
import { missingText, phaseTabs } from './phases/phaseTabs';
import { ProblemsPanel } from './problems/ProblemsPanel';
import { SymbolsPanel } from './symbols/SymbolsPanel';
import { StepPanel } from './step/StepPanel';
import { Tabs } from './tabs/Tabs';
import { TraceBar } from './trace/TraceBar';
import { TraceProvider } from './trace/TraceProvider';

type ResultTab = 'output' | 'problems' | 'symbols' | 'step';

const SAMPLE = `// Factorial ka program
scene factorial(n: number): number {
  agar (n <= 1) { yelo 1; }
  yelo n * factorial(n - 1);
}

rakho x: number = factorial(5);
bolo("Jawab:", x);
`;

const TEXTS = texts(
  { backend: 'Kis par chalana hai?', language: 'Zaban' },
  { backend: 'Run on', language: 'Language' },
);

export function App() {
  const [source, setSource] = useState(SAMPLE);
  const [result, setResult] = useState<CompileResult | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const [language, setLanguage] = useState<Language>('ur');
  const t = TEXTS[language];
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
  useEffect(() => {
    // Tells screen readers and translators which language the page is in.
    document.documentElement.lang = language === 'ur' ? 'ur-Latn' : 'en';
  }, [language]);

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

  /** Opens the step view. The program only moves when the user presses a button there. */
  function openSteps() {
    const compiled = result ?? compileSource();
    if (compiled?.bytecode) setResultTab('step');
  }

  const problems = result && [...result.diagnostics, ...(run?.error ? [run.error] : [])];

  return (
    <LanguageContext value={language}>
      <TraceProvider result={result}>
        <div className="app">
          <header>
            <h1>Jugnu</h1>
            <button type="button" onClick={compileSource}>
              Compile
            </button>
            <button type="button" className="primary" onClick={startOrStop}>
              {isRunning ? 'Stop' : 'Run'}
            </button>
            <button type="button" onClick={openSteps}>
              Step
            </button>
            <label className="choice">
              {t.backend}
              <select
                value={backend}
                disabled={isRunning}
                onChange={(event) => setBackend(event.target.value as Backend)}
              >
                <option value="vm">VM</option>
                <option value="wasm">WebAssembly</option>
              </select>
            </label>
            <label className="choice">
              {t.language}
              <select
                value={language}
                onChange={(event) => setLanguage(event.target.value as Language)}
              >
                <option value="ur">Roman Urdu</option>
                <option value="en">English</option>
              </select>
            </label>
          </header>
          <TraceBar source={source} />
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
            <Tabs
              label="Compiler phases"
              tabs={phaseTabs(result, language)}
              selected={phase}
              onSelect={setPhase}
            />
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
                      <SymbolsPanel
                        semantic={result?.semantic ?? null}
                        missing={missingText(result, language)}
                      />
                    ),
                  },
                  { id: 'step', label: 'Steps', content: <StepPanel result={result} /> },
                ]}
              />
            </div>
          </main>
        </div>
      </TraceProvider>
    </LanguageContext>
  );
}
