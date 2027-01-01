import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Language } from '../compiler/diagnostics/catalog';
import type { CompileResult } from '../compiler/index';
import type { Backend, Job } from '../worker/execute';
import { runProgram } from '../worker/runProgram';
import { compileSafely } from './compileSafely';
import { Editor } from './editor/Editor';
import { LanguageContext, texts } from './language/language';
import { Logo } from './Logo';
import { OutputPanel, type Run } from './output/OutputPanel';
import type { PhaseId } from './phases/phaseStatus';
import { missingText, phaseTabs } from './phases/phaseTabs';
import { ProblemsPanel } from './problems/ProblemsPanel';
import { SymbolsPanel } from './symbols/SymbolsPanel';
import { editProgram, FIRST_PROGRAMS, sourceOf, type Programs } from './samples/programs';
import { SamplePicker } from './samples/SamplePicker';
import { StepPanel } from './step/StepPanel';
import { Sides, type Side } from './tabs/Sides';
import { Tabs } from './tabs/Tabs';
import { savedTheme, saveTheme, ThemeContext, type Theme } from './theme/theme';
import { TraceBar } from './trace/TraceBar';
import { TraceProvider } from './trace/TraceProvider';
import { PanelViewsProvider } from './view/PanelViewsProvider';

type ResultTab = 'output' | 'problems' | 'symbols' | 'step';

const TEXTS = texts(
  {
    backend: 'Kis par chalana hai?',
    language: 'Zaban',
    phases: 'Compiler ke phases',
    results: 'Natije',
    theme: 'Rang',
  },
  {
    backend: 'Run on',
    language: 'Language',
    phases: 'Compiler phases',
    results: 'Results',
    theme: 'Theme',
  },
);

export function App() {
  const [programs, setPrograms] = useState(FIRST_PROGRAMS);
  const source = sourceOf(programs);
  const [result, setResult] = useState<CompileResult | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const [language, setLanguage] = useState<Language>('ur');
  const t = TEXTS[language];
  const [theme, setTheme] = useState(() => savedTheme(() => window.localStorage));
  const [backend, setBackend] = useState<Backend>('vm');
  const [phase, setPhase] = useState<PhaseId>('tokens');
  const [side, setSide] = useState<Side>('code');
  const [resultTab, setResultTab] = useState<ResultTab>('output');

  const stopProgram = useRef<(() => void) | null>(null);
  const isRunning = run?.status === 'running';

  function stop() {
    stopProgram.current?.();
    stopProgram.current = null;
  }
  // Before the page is painted, or a light page would first be dark for a moment.
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  useEffect(() => stop, []); // a program must not outlive the page that shows it
  useEffect(() => {
    // Tells screen readers and translators which language the page is in.
    document.documentElement.lang = language === 'ur' ? 'ur-Latn' : 'en';
  }, [language]);

  function changeTheme(newTheme: Theme) {
    setTheme(newTheme);
    saveTheme(newTheme, () => window.localStorage);
  }

  function changePrograms(newPrograms: Programs) {
    stop();
    setPrograms(newPrograms);
    // The panels describe the old code now, so clear them instead of showing something wrong.
    setResult(null);
    setRun(null);
  }

  function pickProgram(current: string) {
    changePrograms({ ...programs, current });
    setSide('code');
  }

  /** On a narrow screen, the phases are what the user wants to see next, unless there are errors. */
  function compileAndShow() {
    const compiled = compileSource();
    if (compiled?.bytecode) setSide('phases');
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

  const runtimeError = run?.error ?? null;
  // Kept until it really changes, or the editor would underline everything again for each output.
  const problems = useMemo(
    () => result && [...result.diagnostics, ...(runtimeError ? [runtimeError] : [])],
    [result, runtimeError],
  );

  return (
    <ThemeContext value={theme}>
      <LanguageContext value={language}>
        <TraceProvider result={result}>
          <div className="app">
            <header>
              <h1>
                <Logo /> Jugnu
              </h1>
              <SamplePicker
                programs={programs}
                onPick={pickProgram}
              />
              <button type="button" onClick={compileAndShow}>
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
              <label className="choice">
                {t.theme}
                <select value={theme} onChange={(event) => changeTheme(event.target.value as Theme)}>
                  <option value="dark">Dark</option>
                  <option value="light">Light</option>
                </select>
              </label>
            </header>
            <TraceBar source={source} />
            <main>
              <PanelViewsProvider>
                <Sides
                  side={side}
                  onSide={setSide}
                  code={
                    <Editor
                      source={source}
                      onEdit={(newSource) => changePrograms(editProgram(programs, newSource))}
                      problems={problems}
                    />
                  }
                  phases={
                    <Tabs
                      label={t.phases}
                      tabs={phaseTabs(result, language)}
                      selected={phase}
                      onSelect={setPhase}
                    />
                  }
                />
              </PanelViewsProvider>
              <div className="results">
                <Tabs
                  label={t.results}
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
    </ThemeContext>
  );
}
