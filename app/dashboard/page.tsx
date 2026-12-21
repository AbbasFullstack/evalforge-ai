'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import { UserButton } from '@clerk/nextjs';
import Link from 'next/link';
import Image from 'next/image';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { ProviderCatalogEntry, ProviderName } from '../../lib/provider-catalog';
import { calculateUseCaseRecommendation, useCaseModes } from '../../lib/use-case-recommendation.mjs';

type TestCase = { id: number; question: string; expected_answer: string; category: string; created_at: string };
type EvaluationResult = {
  id?: number;
  testCaseId: number;
  provider: string;
  model: string;
  success: boolean;
  answer: string | null;
  score: number | null;
  scoreReason: string | null;
  latencyMs: number;
  error: string | null;
  runId?: string | null;
  createdAt?: string;
};
type BenchmarkRow = {
  model: string;
  provider: string;
  modelKey: string;
  average_score: number | null;
  average_latency_ms: number | null;
  scored_runs: number;
  total_runs: number;
};
type AgentRun = {
  id: number;
  test_case_id: number;
  winner: string | null;
  summary: string;
  created_at: string;
};
type ModelSlot = { provider: ProviderName | ''; model: string };

function getWinnerReason(results: EvaluationResult[]) {
  const successful = results.filter((result) => result.success && result.score !== null);
  if (successful.length !== 2) return null;

  const [first, second] = successful;
  if (first.score === second.score) {
    const latencyDifference = Math.abs(first.latencyMs - second.latencyMs);
    if (latencyDifference === 0) {
      return {
        isTie: true,
        flag: `TIE — both models scored ${first.score}/100`,
        reason: `Scores are tied at ${first.score}/100 and both responses had the same measured latency (${first.latencyMs} ms).`,
      };
    }
    const faster = first.latencyMs < second.latencyMs ? first : second;
    const slower = first.latencyMs < second.latencyMs ? second : first;
    const speedRatio = faster.latencyMs > 0 ? ` (${(slower.latencyMs / faster.latencyMs).toFixed(1)}×)` : '';
    return {
      isTie: true,
      flag: `TIE — ${first.score}/100 each · ${faster.provider} faster by ${(latencyDifference / 1000).toFixed(1)} s${speedRatio}`,
      reason: `Scores are tied at ${first.score}/100. ${faster.provider} was faster by ${(latencyDifference / 1000).toFixed(1)} s${speedRatio}, measured ${faster.latencyMs} ms vs ${slower.latencyMs} ms.`,
    };
  }

  const winner = first.score! > second.score! ? first : second;
  const loser = winner === first ? second : first;
  return {
    isTie: false,
    flag: `${winner.provider} wins`,
    reason: `${winner.provider} won by ${Math.abs(winner.score! - loser.score!)} points (${winner.score}/100 vs ${loser.score}/100).`,
  };
}

const selectableProviders: ProviderName[] = ['Groq', 'OpenRouter', 'Cloudflare Workers AI', 'Fast Router'];

const providerThemes: Record<ProviderName, { className: string; legendClass: string; savedClass: string; icon: string; color: string; glow: string }> = {
  Groq: { className: 'ef-provider-groq', legendClass: 'ef-legend-groq', savedClass: 'ef-saved-score-groq', icon: 'G', color: 'linear-gradient(90deg,#f56c32,#ffb15a)', glow: 'rgba(255,122,49,.32)' },
  OpenRouter: { className: 'ef-provider-openrouter', legendClass: 'ef-legend-openrouter', savedClass: 'ef-saved-score-openrouter', icon: '⬡', color: 'linear-gradient(90deg,#546eff,#a179ff)', glow: 'rgba(102,112,255,.34)' },
  'Cloudflare Workers AI': { className: 'ef-provider-cloudflare', legendClass: 'ef-legend-cloudflare', savedClass: 'ef-saved-score-cloudflare', icon: 'C', color: 'linear-gradient(90deg,#f6821f,#ffb15a)', glow: 'rgba(246,130,31,.30)' },
  'Fast Router': { className: 'ef-provider-fast-router', legendClass: 'ef-legend-fast-router', savedClass: 'ef-saved-score-fast-router', icon: 'F', color: 'linear-gradient(90deg,#38865b,#88ee9d)', glow: 'rgba(95,226,132,.28)' },
};

function providerTheme(provider: string) {
  return providerThemes[provider as ProviderName] || {
    className: 'ef-provider-default',
    legendClass: 'ef-legend-default',
    savedClass: 'ef-saved-score-default',
    icon: provider.slice(0, 1).toUpperCase() || '?',
    color: 'linear-gradient(90deg,#64748b,#cbd5e1)',
    glow: 'rgba(148,163,184,.24)',
  };
}

const workflow = [
  {
    number: '01',
    icon: '✦',
    title: 'Create Test Case',
    description: 'Give every model the same question and a clear expected answer.',
  },
  {
    number: '02',
    icon: '⇄',
    title: 'Run on 2 Models',
    description: 'Compare responses side by side with a consistent evaluation flow.',
  },
  {
    number: '03',
    icon: '◎',
    title: 'Get Score Report',
    description: 'See which answer performed better and why it earned the score.',
  },
];

export default function Home() {
  const [question, setQuestion] = useState('');
  const [expectedAnswer, setExpectedAnswer] = useState('');
  const [category, setCategory] = useState('General');
  const [notice, setNotice] = useState('');
  const [testCases, setTestCases] = useState<TestCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [evaluations, setEvaluations] = useState<Record<number, EvaluationResult[]>>({});
  const [openReportId, setOpenReportId] = useState<number | null>(null);
  const [featuredTestCaseId, setFeaturedTestCaseId] = useState<number | null>(null);
  const [featuredAnswerSlot, setFeaturedAnswerSlot] = useState<'A' | 'B'>('A');
  const [benchmark, setBenchmark] = useState<BenchmarkRow[]>([]);
  const [providerCatalog, setProviderCatalog] = useState<ProviderCatalogEntry[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [slotA, setSlotA] = useState<ModelSlot>({ provider: '', model: '' });
  const [slotB, setSlotB] = useState<ModelSlot>({ provider: '', model: '' });
  const [slotSelectionError, setSlotSelectionError] = useState('');
  const [slotsRestored, setSlotsRestored] = useState(false);
  const [useCaseModeId, setUseCaseModeId] = useState('balanced');
  const [benchmarkError, setBenchmarkError] = useState('');
  const [runningTestCaseIds, setRunningTestCaseIds] = useState<number[]>([]);
  const [evaluationErrors, setEvaluationErrors] = useState<Record<number, string>>({});
  const [agentPhase, setAgentPhase] = useState<'idle' | 'running' | 'done' | 'error'>('idle');
  const [agentStep, setAgentStep] = useState(0);
  const [agentMessage, setAgentMessage] = useState('');
  const [agentModelResults, setAgentModelResults] = useState<EvaluationResult[]>([]);
  const [agentReport, setAgentReport] = useState<AgentRun | null>(null);
  const [agentRuns, setAgentRuns] = useState<AgentRun[]>([]);
  const [agentHistoryError, setAgentHistoryError] = useState('');
  const agentBusy = useRef(false);

  useEffect(() => {
    let active = true;
    fetch('/api/test-cases')
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Load failed');
        if (active) setTestCases(data.testCases || []);
      })
      .catch(() => {
        if (active) setNotice('Database se list load nahi hui. Please try again.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/evaluate')
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Benchmark load failed');
        if (!active) return;
        setBenchmark(data.benchmark || []);
        const grouped: Record<number, EvaluationResult[]> = {};
        for (const result of data.latestResults || []) {
          grouped[result.testCaseId] = [...(grouped[result.testCaseId] || []), result];
        }
        setEvaluations(grouped);
        const newestResult = (data.latestResults || []).reduce((latest: EvaluationResult | null, result: EvaluationResult) => {
          if (!latest) return result;
          const resultTime = new Date(result.createdAt || 0).getTime();
          const latestTime = new Date(latest.createdAt || 0).getTime();
          return resultTime > latestTime || (resultTime === latestTime && (result.id || 0) > (latest.id || 0)) ? result : latest;
        }, null);
        const mostRecentCaseId = newestResult?.testCaseId ?? null;
        setFeaturedTestCaseId((current) => current ?? mostRecentCaseId);
      })
      .catch(() => {
        if (active) setBenchmarkError('Benchmark history could not be loaded.');
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/agent/runs')
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not load agent history.');
        if (active) setAgentRuns(data.runs || []);
      })
      .catch(() => {
        if (active) setAgentHistoryError('Agent run history could not be loaded.');
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/model-catalog')
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Model list load failed.');
        if (active) setProviderCatalog(data.providers || []);
      })
      .catch(() => {
        if (active) setProviderCatalog(selectableProviders.map((provider) => ({
          provider,
          available: false,
          reason: 'Provider model list could not be loaded.',
          models: [],
        })));
      })
      .finally(() => { if (active) setCatalogLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (catalogLoading) return;
    try {
      const saved = localStorage.getItem('evalforge-model-slots-v1');
      if (saved) {
        const parsed = JSON.parse(saved) as { slotA?: ModelSlot; slotB?: ModelSlot };
        const restoreValidSlot = (value: ModelSlot | undefined): ModelSlot => {
          if (!value || !selectableProviders.includes(value.provider as ProviderName) || typeof value.model !== 'string') return { provider: '', model: '' };
          const entry = providerCatalog.find((provider) => provider.provider === value.provider);
          return entry?.available && entry.models.some((model) => model.id === value.model)
            ? { provider: value.provider, model: value.model }
            : { provider: '', model: '' };
        };
        const restoredA = restoreValidSlot(parsed.slotA);
        let restoredB = restoreValidSlot(parsed.slotB);
        if (restoredA.provider && restoredA.provider === restoredB.provider) restoredB = { provider: '', model: '' };
        setSlotA(restoredA);
        setSlotB(restoredB);
      }
    } catch {
      localStorage.removeItem('evalforge-model-slots-v1');
    } finally {
      setSlotsRestored(true);
    }
  }, [catalogLoading, providerCatalog]);

  useEffect(() => {
    if (!slotsRestored) return;
    try {
      localStorage.setItem('evalforge-model-slots-v1', JSON.stringify({ slotA, slotB }));
    } catch {
      // Storage can be unavailable in private browsing; selectors remain usable in memory.
    }
  }, [slotA, slotB, slotsRestored]);

  function updateSlotProvider(slot: 'A' | 'B', value: string) {
    if (value === '') {
      setSlotSelectionError('');
      const setter = slot === 'A' ? setSlotA : setSlotB;
      setter({ provider: '', model: '' });
      return;
    }
    if (!selectableProviders.includes(value as ProviderName)) return;
    const otherProvider = slot === 'A' ? slotB.provider : slotA.provider;
    if (value === otherProvider) {
      setSlotSelectionError('Slot A and Slot B must use different providers.');
      return;
    }
    setSlotSelectionError('');
    const setter = slot === 'A' ? setSlotA : setSlotB;
    setter({ provider: value as ProviderName, model: '' });
  }

  function updateSlotModel(slot: 'A' | 'B', model: string) {
    setSlotSelectionError('');
    const setter = slot === 'A' ? setSlotA : setSlotB;
    setter((current) => ({ ...current, model }));
  }

  const selectedSlotsValid = Boolean(
    slotA.provider && slotA.model && slotB.provider && slotB.model &&
    slotA.provider !== slotB.provider &&
    providerCatalog.find((entry) => entry.provider === slotA.provider)?.models.some((model) => model.id === slotA.model) &&
    providerCatalog.find((entry) => entry.provider === slotB.provider)?.models.some((model) => model.id === slotB.model),
  );

  async function handleRunAgent() {
    if (!selectedSlotsValid || !slotA.provider || !slotB.provider) {
      setAgentPhase('error');
      setAgentStep(1);
      setAgentMessage('Select two available models from different providers before running the agent.');
      return;
    }
    if (agentBusy.current) return;
    agentBusy.current = true;
    let activeStep = 1;
    setAgentPhase('running');
    setAgentStep(1);
    setAgentMessage('Creating one new API performance and caching test case.');
    setAgentModelResults([]);
    setAgentReport(null);

    try {
      const createResponse = await fetch('/api/agent/create-test-case', { method: 'POST' });
      const createData = await createResponse.json();
      if (!createResponse.ok) throw new Error(createData.error || 'The agent could not create a test case.');
      const testCase = createData.testCase as TestCase | undefined;
      if (!testCase?.id) throw new Error('The agent did not return a saved test case.');
      setTestCases((current) => [testCase, ...current.filter((item) => item.id !== testCase.id)]);

      activeStep = 2;
      setAgentStep(2);
      setAgentMessage(`Created test case #${testCase.id}. Running both existing models now.`);
      const evaluateResponse = await fetch('/api/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ test_case_id: testCase.id, slot_a: slotA, slot_b: slotB }),
      });
      const evaluateData = await evaluateResponse.json();
      if (!evaluateResponse.ok) throw new Error(evaluateData.error || 'Model evaluation could not complete.');
      const results = (evaluateData.results || []) as EvaluationResult[];
      setAgentModelResults(results);
      setFeaturedTestCaseId(testCase.id);
      setFeaturedAnswerSlot('A');
      setEvaluations((current) => ({ ...current, [testCase.id]: results }));
      setBenchmark(evaluateData.benchmark || []);

      activeStep = 3;
      setAgentStep(3);
      setAgentMessage('Both model attempts are saved. Preparing and saving the comparison report.');
      const reportResponse = await fetch('/api/agent/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ test_case_id: testCase.id, run_id: evaluateData.runId, slot_a: slotA, slot_b: slotB }),
      });
      const reportData = await reportResponse.json();
      if (!reportResponse.ok) throw new Error(reportData.error || 'The agent report could not be saved.');
      const report = reportData.run as AgentRun | undefined;
      if (!report?.id) throw new Error('The agent did not return a saved report.');
      setAgentReport(report);
      setAgentRuns((current) => [report, ...current.filter((run) => run.id !== report.id)].slice(0, 3));
      setAgentHistoryError('');
      setAgentMessage(`Completed all three steps. Report saved for test case #${testCase.id}.`);
      setAgentPhase('done');
    } catch (error) {
      setAgentStep(activeStep);
      setAgentMessage(error instanceof Error ? error.message : 'The agent run failed. Try again.');
      setAgentPhase('error');
    } finally {
      agentBusy.current = false;
    }
  }

  async function handleEvaluate(testCaseId: number) {
    if (!selectedSlotsValid || !slotA.provider || !slotB.provider) {
      setEvaluationErrors((current) => ({ ...current, [testCaseId]: 'Choose two available models from different providers first.' }));
      return;
    }
    setRunningTestCaseIds((current) => [...current, testCaseId]);
    setEvaluationErrors((current) => ({ ...current, [testCaseId]: '' }));
    try {
      const response = await fetch('/api/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ test_case_id: testCaseId, slot_a: slotA, slot_b: slotB }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Evaluation failed.');
      setFeaturedTestCaseId(testCaseId);
      setFeaturedAnswerSlot('A');
      setEvaluations((current) => ({ ...current, [testCaseId]: data.results || [] }));
      setBenchmark(data.benchmark || []);
      setBenchmarkError('');
    } catch (error) {
      setEvaluationErrors((current) => ({
        ...current,
        [testCaseId]: error instanceof Error ? error.message : 'Evaluation failed. Try again.',
      }));
    } finally {
      setRunningTestCaseIds((current) => current.filter((id) => id !== testCaseId));
    }
  }

  async function handleDelete(id: number) {
    const res = await fetch('/api/test-cases?id=' + id, { method: 'DELETE' });
    if (res.ok) {
      setTestCases((prev) => prev.filter((item) => item.id !== id));
      setNotice('Test case deleted.');
    } else {
      setNotice('Delete failed. Please try again.');
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!question.trim() || !expectedAnswer.trim()) {
      setNotice('Question aur expected answer dono likho.');
      return;
    }
    setSaving(true);
    setNotice('');
    try {
      const res = await fetch('/api/test-cases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, expectedAnswer, category }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Save failed');
      setTestCases((prev) => [data.testCase, ...prev]);
      setQuestion('');
      setExpectedAnswer('');
      setCategory('General');
      setNotice('Saved to Neon database. Refresh karke bhi rahega.');
    } catch {
      setNotice('Save failed. Database check karo, fake success nahi bolenge.');
    } finally {
      setSaving(false);
    }
  }

  const displayedBenchmarkModels = benchmark;
  const selectedBenchmarkRows = selectedSlotsValid
    ? [
        benchmark.find((row) => row.provider === slotA.provider && row.model === slotA.model),
        benchmark.find((row) => row.provider === slotB.provider && row.model === slotB.model),
      ].filter((row): row is BenchmarkRow => Boolean(row?.average_score !== null && row?.average_score !== undefined))
    : [];
  const insightRows = selectedBenchmarkRows.length === 2 ? selectedBenchmarkRows : benchmark.filter((row) => row.average_score !== null);
  const scoredInsightRows = insightRows.filter((row) => row.average_score !== null);
  let benchmarkInsight = 'Run evaluations to create a data-based model comparison insight.';
  if (scoredInsightRows.length === 1) {
    const row = scoredInsightRows[0];
    benchmarkInsight = `${row.provider} · ${row.model} averages ${Number(row.average_score).toFixed(1)}/100 across ${row.scored_runs} scored runs.`;
  } else if (scoredInsightRows.length >= 2) {
    const orderedByScore = [...scoredInsightRows].sort((a, b) => Number(b.average_score) - Number(a.average_score));
    const scoreLeader = orderedByScore[0];
    const nextBestScore = orderedByScore[1];
    const scoreDifference = Number(scoreLeader.average_score) - Number(nextBestScore.average_score);
    const scoreText = scoreDifference === 0
      ? `${scoreLeader.provider} and ${nextBestScore.provider} have the same average score (${Number(scoreLeader.average_score).toFixed(1)}/100).`
      : `${scoreLeader.provider} · ${scoreLeader.model} averages ${scoreDifference.toFixed(1)} points higher than the next model.`;
    const fastest = scoredInsightRows.filter((row) => Number(row.average_latency_ms) > 0).sort((a, b) => Number(a.average_latency_ms) - Number(b.average_latency_ms))[0];
    const speedText = fastest ? ` ${fastest.provider} · ${fastest.model} has the fastest average latency at ${Number(fastest.average_latency_ms).toLocaleString()} ms.` : '';
    benchmarkInsight = `${scoreText}${speedText}`;
  }

  const fallbackFeaturedCaseId = Object.keys(evaluations).map(Number).sort((a, b) => b - a)[0] ?? null;
  const selectedFeaturedCaseId = featuredTestCaseId ?? fallbackFeaturedCaseId;
  const featuredResults = selectedFeaturedCaseId === null ? [] : evaluations[selectedFeaturedCaseId] || [];
  const featuredAnswerResult = featuredResults[featuredAnswerSlot === 'A' ? 0 : 1];
  const activeUseCaseMode = useCaseModes.find((mode) => mode.id === useCaseModeId) || useCaseModes[0];
  const useCaseRecommendation = calculateUseCaseRecommendation(
    activeUseCaseMode,
    slotA.provider && slotA.model && slotB.provider && slotB.model
      ? [{ provider: slotA.provider, model: slotA.model }, { provider: slotB.provider, model: slotB.model }]
      : [],
    benchmark,
  );
  const featuredComparison = getWinnerReason(featuredResults);
  const featuredWinner = featuredComparison && !featuredComparison.isTie
    ? featuredComparison.flag.replace(' wins', '')
    : null;

  return (
    <main className="ef-app-shell ef-dashboard-shell min-h-screen overflow-hidden text-white">
      <div className="ef-ambient pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -left-40 -top-40 h-[520px] w-[520px] rounded-full bg-violet-600/20 blur-[140px]" />
        <div className="absolute right-[-180px] top-[30%] h-[480px] w-[480px] rounded-full bg-cyan-500/10 blur-[140px]" />
        <div className="absolute bottom-[-220px] left-[25%] h-[500px] w-[500px] rounded-full bg-fuchsia-500/10 blur-[160px]" />
        <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.025)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.025)_1px,transparent_1px)] bg-[size:56px_56px]" />
      </div>

      <aside className="ef-sidebar" aria-label="Dashboard navigation">
        <Link href="/" className="ef-brand" aria-label="EvalForge AI home">
          <span className="ef-brand-mark">E</span>
          <span><strong>EvalForge AI</strong><small>AURORA LAB</small></span>
        </Link>
        <nav className="ef-sidebar-nav">
          <a href="#top"><span aria-hidden="true">⌂</span>Dashboard</a>
          <a href="#saved-cases" className="ef-sidebar-active"><span aria-hidden="true">✦</span>Model Comparison</a>
          <a href="#benchmark-section"><span aria-hidden="true">◴</span>Benchmark</a>
          <a href="#agent-section"><span aria-hidden="true">▤</span>Reports</a>
          <a href="#create"><span aria-hidden="true">⚙</span>Settings</a>
        </nav>
        <div className="ef-sidebar-promo"><strong>Better Evals</strong><span>Brighter Models</span><i aria-hidden="true">✧</i></div>
      </aside>

      <div className="ef-dashboard-main">
        <header className="ef-topbar">
          <Link href="/" className="ef-mobile-brand" aria-label="EvalForge AI home"><span className="ef-brand-mark">E</span><span className="ef-mobile-brand-copy"><strong>EvalForge <i>AI</i></strong><small>AURORA LAB</small></span></Link>
          <p className="ef-breadcrumb">Explore <span>›</span> Evaluate <span>›</span> Elevate <span>›</span></p>
          <nav className="ef-topbar-links" aria-label="Dashboard sections">
            <a href="#saved-cases">MODELS</a><span>/</span><a href="#benchmark-heading">METRICS</a><span>/</span><a href="#benchmark-heading">INSIGHTS</a>
          </nav>
          <div className="ef-user-wrap"><UserButton /></div>
        </header>

        <div className="ef-page-content">
          <section id="top" className="ef-comparison-hero">
            <div className="ef-hero-heading">
              <p className="ef-eyebrow">AI MODEL EVALUATION FOR REAL-WORLD IMPACT</p>
              <h1>Model Comparison</h1>
              <p className="ef-hero-subtitle">Benchmark performance. Uncover insights. Choose the best model for your use case.</p>
            </div>
            <div className="ef-hero-showcase">
              {featuredResults.map((result, resultIndex) => {
                const theme = providerTheme(result.provider);
                const cardClass = resultIndex === 0 ? 'ef-hero-card-left' : 'ef-hero-card-right';
                const isWinner = featuredWinner === result.provider;
                return (
                  <article key={`${result.runId || 'legacy'}:${result.provider}:${result.model}`} className={`ef-glass-card ef-provider-card ef-hero-model-card ${theme.className} ${cardClass}`}>
                    <div className="ef-hero-card-head">
                      <div className={`ef-provider-icon ${theme.className}`} aria-hidden="true">{theme.icon}</div>
                      <div className="ef-hero-provider-name"><h2>{result.provider}</h2><p>{result.model}</p></div>
                      {isWinner && <span className="ef-winner-badge ef-hero-winner">★ Winner</span>}
                    </div>
                    <div className="ef-hero-card-body">
                      <div className="ef-score-ring ef-hero-ring" style={{ '--ef-score-angle': `${(result?.score ?? 0) * 3.6}deg`, '--ef-score-color': `var(--ef-provider-color)` } as React.CSSProperties}>
                        <div className="ef-score-ring__inner">
                          <span className="ef-hero-score-value">{result?.success && result.score !== null ? result.score : '—'}</span>
                          <span className="ef-hero-score-label">Score</span>
                        </div>
                      </div>
                      <div className="ef-hero-answer">
                        <h3>Answer Excerpt</h3>
                        {result?.success ? (
                          <div className="ef-markdown-output ef-hero-excerpt">
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>{result.answer || ''}</ReactMarkdown>
                          </div>
                        ) : (
                          <p>{result?.error || (selectedFeaturedCaseId === null ? 'Run an evaluation to show saved scores.' : 'No successful saved result for this model.')}</p>
                        )}
                        {result?.success && <small>{result.latencyMs} ms latency</small>}
                      </div>
                    </div>
                  </article>
                );
              })}
              {featuredResults.length === 0 && <p className="ef-winner-reason ef-winner-reason-pending">No complete saved run pair yet. Run an evaluation to populate the comparison.</p>}
              <div className="ef-crystal-stage" aria-hidden="true">
                <div className="ef-crystal-aura" />
                <div className="ef-crystal-orbit ef-crystal-orbit-one" />
                <div className="ef-crystal-orbit ef-crystal-orbit-two" />
                <div className="ef-crystal-pedestal" />
                <Image src="/images/aurora-ai-crystal.webp" alt="" width={900} height={1200} priority className="ef-crystal-image" />
                <span className="ef-crystal-ai">AI</span>
              </div>
            </div>
            <div className="ef-provider-legend" aria-label="Compared providers">
              {featuredResults.map((result) => <span key={result.provider}><i className={`ef-legend-dot ${providerTheme(result.provider).legendClass}`} />{result.provider}</span>)}
            </div>
            {featuredComparison ? (
              <div className={`ef-winner-reason ${featuredComparison.isTie ? 'ef-winner-reason-tie' : ''}`} role="status">
                {featuredComparison.isTie && <strong className="ef-tie-flag">TIE</strong>}
                <p><strong>Winner Reason:</strong> {featuredComparison.reason}</p>
              </div>
            ) : (
              <p className="ef-winner-reason ef-winner-reason-pending" role="status"><strong>Winner Reason:</strong> Available when both models return a scored result.</p>
            )}
          </section>

          <section className="ef-mobile-answer-panel ef-glass-card" aria-label="Answer excerpt">
            <div className="ef-mobile-answer-heading">
              <h2>Answer Excerpt</h2>
              <div className="ef-mobile-answer-switch" role="group" aria-label="Choose model response">
                {(['A', 'B'] as const).map((slot, index) => {
                  const result = featuredResults[index];
                  return (
                    <button key={slot} type="button" aria-pressed={featuredAnswerSlot === slot} onClick={() => setFeaturedAnswerSlot(slot)}>
                      <span>Slot {slot}</span><small>{result?.provider || 'No result'}</small>
                    </button>
                  );
                })}
              </div>
            </div>
            {featuredAnswerResult?.success ? (
              <div className="ef-mobile-answer-content">
                <p className="ef-mobile-answer-model">{featuredAnswerResult.provider} · {featuredAnswerResult.model}</p>
                <div className="ef-markdown-output">
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={{
                      table: ({ children, ...props }) => (
                        <div className="ef-markdown-table-scroll">
                          <table {...props}>{children}</table>
                        </div>
                      ),
                    }}
                  >
                    {featuredAnswerResult.answer || ''}
                  </ReactMarkdown>
                </div>
                <p className="ef-mobile-answer-latency">{featuredAnswerResult.latencyMs} ms latency</p>
              </div>
            ) : (
              <p role="status" className="ef-mobile-answer-empty">
                {featuredAnswerResult?.error || (featuredResults.length === 0 ? 'Run an evaluation to show saved answers.' : 'No successful saved answer for this slot.')}
              </p>
            )}
          </section>

          <section id="model-slots" className="relative z-10 mx-auto w-full max-w-6xl px-5 pt-5 sm:px-8" aria-labelledby="model-slots-heading">
            <div className="ef-glass-card rounded-2xl border border-white/10 bg-white/[0.04] p-5 sm:p-6">
              <div className="mb-4">
                <h2 id="model-slots-heading" className="text-lg font-bold">Select two models</h2>
                <p className="mt-1 text-xs text-white/45">Choose a different provider for each slot. Model options come from provider model lists and are cached for 24 hours.</p>
              </div>
              <div className="ef-model-slots-grid grid gap-4 md:grid-cols-2">
                {([
                  { key: 'A' as const, title: 'Slot A', value: slotA, otherProvider: slotB.provider },
                  { key: 'B' as const, title: 'Slot B', value: slotB, otherProvider: slotA.provider },
                ]).map((slot) => {
                  const catalogEntry = providerCatalog.find((entry) => entry.provider === slot.value.provider);
                  return (
                    <div key={slot.key} className="min-w-0 rounded-xl border border-white/10 bg-black/20 p-4">
                      <h3 className="mb-3 text-sm font-bold text-white/85">{slot.title}</h3>
                      <label className="block text-xs font-semibold text-white/60" htmlFor={`provider-slot-${slot.key}`}>Provider</label>
                      <select
                        id={`provider-slot-${slot.key}`}
                        value={slot.value.provider}
                        onChange={(event) => updateSlotProvider(slot.key, event.target.value)}
                        className="mt-2 w-full min-w-0 rounded-xl border border-white/10 bg-[#111115] px-3 py-3 text-sm text-white outline-none focus:border-violet-300/50"
                      >
                        <option value="">{catalogLoading ? 'Loading provider lists…' : 'Select provider'}</option>
                        {selectableProviders.map((provider) => {
                          const entry = providerCatalog.find((item) => item.provider === provider);
                          const isUnavailable = !entry?.available || entry.models.length === 0;
                          const label = catalogLoading ? `${provider} · checking…` : isUnavailable ? `${provider} · Unavailable` : `${provider} · ${entry.models.length} models`;
                          return <option key={provider} value={provider} disabled={catalogLoading || isUnavailable || slot.otherProvider === provider}>{label}</option>;
                        })}
                      </select>
                      <label className="mt-3 block text-xs font-semibold text-white/60" htmlFor={`model-slot-${slot.key}`}>Model</label>
                      <select
                        id={`model-slot-${slot.key}`}
                        value={slot.value.model}
                        onChange={(event) => updateSlotModel(slot.key, event.target.value)}
                        disabled={!catalogEntry?.available || catalogLoading}
                        className="mt-2 w-full min-w-0 rounded-xl border border-white/10 bg-[#111115] px-3 py-3 text-sm text-white outline-none focus:border-violet-300/50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <option value="">{slot.value.provider ? 'Select model' : 'Select a provider first'}</option>
                        {(catalogEntry?.models || []).map((model) => <option key={model.id} value={model.id}>{model.name} ({model.id})</option>)}
                      </select>
                      {slot.value.provider && !catalogEntry?.available && <p className="mt-2 break-words text-xs text-amber-200/75">{catalogEntry?.reason || 'Unavailable'}</p>}
                    </div>
                  );
                })}
              </div>
              {!catalogLoading && providerCatalog.some((entry) => !entry.available) && (
                <div className="mt-4 grid gap-2 sm:grid-cols-2" aria-label="Provider availability">
                  {providerCatalog.filter((entry) => !entry.available).map((entry) => (
                    <p key={entry.provider} className="break-words rounded-lg border border-amber-200/10 bg-amber-100/[0.025] px-3 py-2 text-xs leading-5 text-amber-100/65">
                      <strong className="text-amber-100/85">{entry.provider} · Unavailable:</strong> {entry.reason || 'Model discovery is unavailable.'}
                    </p>
                  ))}
                </div>
              )}
              {slotSelectionError && <p role="alert" className="mt-3 text-xs text-amber-200">{slotSelectionError}</p>}
              {!selectedSlotsValid && !slotSelectionError && <p className="mt-3 text-xs text-white/40">Select one available model in each slot from different providers to enable evaluation.</p>}
            </div>
          </section>

          <section id="use-case-mode" className="relative z-10 mx-auto w-full max-w-6xl px-5 pt-5 sm:px-8" aria-labelledby="use-case-heading">
            <div className="ef-glass-card rounded-2xl border border-violet-300/15 bg-gradient-to-br from-violet-500/[0.07] via-white/[0.035] to-cyan-400/[0.035] p-5 sm:p-6">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-violet-300">Decision lens</p>
                <h2 id="use-case-heading" className="mt-2 text-xl font-bold">Use-Case Mode</h2>
                <p className="mt-1 text-sm text-white/50">Choose what matters most for your work.</p>
              </div>
              <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Choose a use-case mode">
                {useCaseModes.map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    aria-pressed={useCaseModeId === mode.id}
                    onClick={() => setUseCaseModeId(mode.id)}
                    className={`max-w-full rounded-full border px-4 py-2.5 text-left text-sm transition ${useCaseModeId === mode.id ? 'border-violet-300/40 bg-violet-400/15 text-white shadow-lg shadow-violet-950/20' : 'border-white/10 bg-black/20 text-white/65 hover:border-white/20 hover:text-white'}`}
                  >
                    <span className="block font-semibold">{mode.name}</span>
                    <span className="mt-0.5 block text-xs text-white/45">{mode.label}</span>
                  </button>
                ))}
              </div>
              <div className="mt-5 rounded-2xl border border-cyan-300/15 bg-black/20 p-4 sm:p-5" aria-live="polite">
                {!useCaseRecommendation ? (
                  <p className="text-sm leading-6 text-white/55">Select two models and run at least one evaluation to get a use-case recommendation.</p>
                ) : (
                  <>
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-cyan-200">Best for {activeUseCaseMode.name}: {useCaseRecommendation.isTie ? 'Tie for this use case' : `${useCaseRecommendation.winner?.provider} · ${useCaseRecommendation.winner?.model}`}</p>
                    <div className="mt-4 grid min-w-0 gap-3 sm:grid-cols-2">
                      {useCaseRecommendation.models.map((model) => (
                        <article key={`${model.provider}:${model.model}`} className="min-w-0 rounded-xl border border-white/10 bg-white/[0.035] p-4">
                          <p className="break-words text-xs font-semibold text-white/55">{model.provider} · {model.model}</p>
                          <p className="mt-2 text-2xl font-black tracking-tight text-white">{model.weightedScore.toFixed(1)}<span className="ml-1 text-xs font-medium text-white/40">weighted</span></p>
                          <p className="mt-2 text-xs leading-5 text-white/55">Average score {model.averageScore.toFixed(1)}/100 · average latency {model.averageLatency.toLocaleString()} ms · {model.successfulRuns} successful run{model.successfulRuns === 1 ? '' : 's'}</p>
                        </article>
                      ))}
                    </div>
                    <p className="mt-4 text-sm leading-6 text-white/65">
                      {useCaseRecommendation.isTie
                        ? `Tie for this use case: the weighted scores differ by less than 1.0 point. ${useCaseRecommendation.models[0].provider} averaged ${useCaseRecommendation.models[0].averageScore.toFixed(1)}/100 at ${useCaseRecommendation.models[0].averageLatency.toLocaleString()} ms over ${useCaseRecommendation.models[0].successfulRuns} successful runs; ${useCaseRecommendation.models[1].provider} averaged ${useCaseRecommendation.models[1].averageScore.toFixed(1)}/100 at ${useCaseRecommendation.models[1].averageLatency.toLocaleString()} ms over ${useCaseRecommendation.models[1].successfulRuns} successful runs.`
                        : `${useCaseRecommendation.winner?.provider} is recommended because its weighted score is higher. ${useCaseRecommendation.models[0].provider} averaged ${useCaseRecommendation.models[0].averageScore.toFixed(1)}/100 at ${useCaseRecommendation.models[0].averageLatency.toLocaleString()} ms over ${useCaseRecommendation.models[0].successfulRuns} successful runs; ${useCaseRecommendation.models[1].provider} averaged ${useCaseRecommendation.models[1].averageScore.toFixed(1)}/100 at ${useCaseRecommendation.models[1].averageLatency.toLocaleString()} ms over ${useCaseRecommendation.models[1].successfulRuns} successful runs.`}
                    </p>
                    <p className="mt-3 border-t border-white/10 pt-3 text-xs leading-5 text-white/40">
                      Weighted score = ({Math.round(activeUseCaseMode.scoreWeight * 100)}% × average score) + ({Math.round(activeUseCaseMode.speedWeight * 100)}% × speed score); speed score = fastest average latency ÷ this model’s average latency × 100.
                    </p>
                  </>
                )}
              </div>
            </div>
          </section>

      <section id="agent-section" className="relative z-10 mx-auto max-w-6xl px-5 pb-16 sm:px-8" aria-labelledby="agent-heading">
        <div className="ef-glass-card rounded-3xl border border-violet-300/15 bg-gradient-to-br from-violet-500/[0.08] via-white/[0.035] to-cyan-400/[0.04] p-5 shadow-2xl shadow-violet-950/20 sm:p-7">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-violet-300">One run per click · no automatic runs</p>
              <h2 id="agent-heading" className="mt-2 text-2xl font-bold tracking-tight">AI Agent</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-white/50">Creates one API performance and caching test case, runs both configured models, then saves a short comparison report.</p>
            </div>
            <button
              type="button"
              onClick={handleRunAgent}
              disabled={agentPhase === 'running' || !selectedSlotsValid}
              className="shrink-0 rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-500 px-6 py-3.5 text-sm font-bold shadow-lg shadow-violet-900/30 transition hover:scale-[1.02] disabled:cursor-wait disabled:opacity-50"
            >
              {agentPhase === 'running' ? 'Agent Running…' : 'Run Agent'}
            </button>
          </div>

          {agentPhase !== 'idle' && (
            <div className="mt-6 rounded-2xl border border-white/10 bg-black/20 p-4 sm:p-5" aria-live="polite">
              <ol className="grid gap-3 md:grid-cols-3">
                {['Create one test case', 'Run both models', 'Save the report'].map((label, index) => {
                  const number = index + 1;
                  const complete = agentPhase === 'done' || (agentPhase === 'running' && agentStep > number);
                  const active = agentPhase === 'running' && agentStep === number;
                  const failed = agentPhase === 'error' && agentStep === number;
                  return (
                    <li key={label} className={`flex items-center gap-3 rounded-xl border px-3 py-3 text-sm ${complete ? 'border-emerald-300/20 bg-emerald-300/5 text-emerald-200' : failed ? 'border-red-300/20 bg-red-300/5 text-red-200' : active ? 'border-violet-300/30 bg-violet-300/10 text-violet-100' : 'border-white/10 text-white/40'}`}>
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-current/20 text-xs font-bold">{complete ? '✓' : failed ? '!' : `0${number}`}</span>
                      <span>{label}{active ? ' · in progress' : failed ? ' · failed' : complete ? ' · complete' : ''}</span>
                    </li>
                  );
                })}
              </ol>
              <p className={`mt-4 text-sm leading-6 ${agentPhase === 'error' ? 'text-red-200' : agentPhase === 'done' ? 'text-emerald-200' : 'text-white/70'}`} role={agentPhase === 'error' ? 'alert' : 'status'}>{agentMessage}</p>

              {agentModelResults.length > 0 && (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {agentModelResults.map((result) => {
                    const theme = providerTheme(result.provider);
                    const validScores = agentModelResults.filter((item) => item.success && item.score !== null);
                    const won = validScores.length === 2 && result.success && result.score !== null && result.score === Math.max(...validScores.map((item) => item.score ?? 0)) && validScores[0].score !== validScores[1].score;
                    return (
                      <div key={result.model} className={`ef-glass-card ef-provider-card ${theme.className} ef-safe-wrap relative min-w-0 rounded-2xl border px-4 py-4 text-sm`}>
                        {won && <span className="ef-winner-badge absolute right-3 top-3 px-3 py-1 text-xs font-extrabold">🏆 Winner</span>}
                        <p className="break-words pr-2 font-semibold text-white/85">{result.provider} · {result.model}</p>
                        {result.score !== null ? (
                          <div className="ef-score-ring mx-auto mt-4" style={{ '--ef-score-angle': `${result.score * 3.6}deg`, '--ef-score-color': 'var(--ef-provider-color)' } as React.CSSProperties}>
                            <div className="ef-score-ring__inner">
                              <span className="text-4xl font-black tracking-tight text-white">{result.score}<span className="ml-1 text-base font-medium text-white/45">/100</span></span>
                              <span className="mt-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-white/45">Score</span>
                            </div>
                          </div>
                        ) : null}
                        <p className={`mt-3 break-words ${result.success ? 'text-emerald-200' : 'text-amber-200'}`}>
                          {result.success ? `Score ${result.score}/100 · ${result.latencyMs} ms` : `Error: ${result.error || 'No result returned.'}`}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}

              {agentReport && (
                <div className="mt-4 rounded-2xl border border-cyan-300/20 bg-cyan-300/[0.05] p-4">
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-cyan-200">Saved agent report · {agentReport.winner ? `Winner: ${agentReport.winner}` : 'No winner'}</p>
                  <p className="mt-2 text-sm leading-6 text-white/75">{agentReport.summary}</p>
                </div>
              )}
            </div>
          )}

          <div className="mt-7 border-t border-white/10 pt-5">
            <div className="flex items-center justify-between gap-4">
              <h3 className="text-base font-bold">Last 3 Agent Runs</h3>
              <span className="text-xs text-white/35">Saved reports for your account</span>
            </div>
            {agentHistoryError && <p role="status" className="mt-3 text-sm text-amber-200/80">{agentHistoryError}</p>}
            {agentRuns.length === 0 ? (
              <p className="mt-3 text-sm text-white/40">No completed agent reports yet.</p>
            ) : (
              <div className="mt-4 grid gap-3">
                {agentRuns.slice(0, 3).map((run) => (
              <article key={run.id} className="ef-glass-card rounded-2xl border border-white/10 bg-black/20 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-violet-200">{run.winner ? `Winner: ${run.winner}` : 'No winner — model results incomplete'}</p>
                      <p className="text-xs text-white/35">Test case #{run.test_case_id} · {new Date(run.created_at).toLocaleString()}</p>
                    </div>
                    <p className="mt-2 text-sm leading-6 text-white/65">{run.summary}</p>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      <section id="create" className="relative z-10 mx-auto grid max-w-6xl gap-8 px-5 pb-24 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:gap-12">
        <div>
          <div className="mb-7 flex items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-violet-300">Start the benchmark</p><h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Create a test case</h2></div><span className="hidden rounded-full border border-white/10 px-3 py-1 text-[10px] text-white/35 sm:block">Step 2 · Neon connected</span></div>
          <form onSubmit={handleSubmit} className="ef-glass-card rounded-3xl border border-white/10 bg-white/[0.04] p-5 shadow-2xl shadow-violet-950/20 sm:p-7">
            <label className="block text-sm font-semibold text-white/80" htmlFor="question">Question</label>
            <textarea id="question" value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="e.g. Explain why caching improves API performance..." className="mt-3 min-h-36 w-full resize-y rounded-2xl border border-white/10 bg-black/25 px-4 py-4 text-sm leading-6 text-white outline-none transition placeholder:text-white/25 focus:border-violet-300/50 focus:ring-4 focus:ring-violet-500/10" />
            <label className="mt-6 block text-sm font-semibold text-white/80" htmlFor="expected-answer">Expected answer</label>
            <textarea id="expected-answer" value={expectedAnswer} onChange={(event) => setExpectedAnswer(event.target.value)} placeholder="Write the key points a strong answer should include..." className="mt-3 min-h-36 w-full resize-y rounded-2xl border border-white/10 bg-black/25 px-4 py-4 text-sm leading-6 text-white outline-none transition placeholder:text-white/25 focus:border-violet-300/50 focus:ring-4 focus:ring-violet-500/10" />
            <div className="mt-6 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end"><div><label className="block text-sm font-semibold text-white/80" htmlFor="category">Category</label><select id="category" value={category} onChange={(event) => setCategory(event.target.value)} className="mt-3 w-full appearance-none rounded-xl border border-white/10 bg-[#111115] px-4 py-3 text-sm text-white outline-none focus:border-violet-300/50"><option>General</option><option>Coding</option><option>Math</option><option>Reasoning</option></select></div><button type="submit" className="rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-500 px-6 py-3.5 text-sm font-bold shadow-lg shadow-violet-900/30 transition hover:scale-[1.02] hover:shadow-violet-500/20 active:scale-[0.98]">{saving ? 'Saving...' : 'Save Test Case'}</button></div>
            {notice && <p role="status" className="mt-5 rounded-xl border border-emerald-300/20 bg-emerald-300/5 px-4 py-3 text-sm leading-6 text-emerald-200">{notice}</p>}
          </form>
        </div>

      </section>


        <section id="saved-cases" className="ef-saved-cases-section relative z-10 mx-auto max-w-6xl px-5 pb-24 sm:px-8">
          <div className="ef-saved-cases-heading">
            <div><p className="ef-saved-cases-eyebrow">YOUR WORKSPACE</p><h2>Saved Test Cases</h2><p>{testCases.length} test case{testCases.length === 1 ? '' : 's'} ready for evaluation</p></div>
            <a href="#create" className="ef-saved-new-case"><span aria-hidden="true">＋</span> New Test Case</a>
          </div>
          {loading ? (
            <p className="ef-saved-empty">Loading saved cases…</p>
          ) : testCases.length === 0 ? (
            <p className="ef-saved-empty">No test cases saved yet. Create your first test case to begin a comparison.</p>
          ) : (
            <div className="mt-6 grid gap-4">
              {testCases.map((item) => (
                <article key={item.id} className="ef-glass-card ef-saved-case-card">
                  <div className="ef-saved-case-heading-row">
                    <span className="ef-saved-case-bookmark" aria-hidden="true">▰</span>
                    <div className="ef-saved-question-wrap"><p className="ef-saved-question">{item.question}</p><span className="ef-saved-category">✦ {item.category}</span></div>
                    <button type="button" onClick={() => handleDelete(item.id)} className="ef-saved-delete" aria-label={`Delete test case ${item.id}`} title="Delete test case">Delete</button>
                  </div>
                  <p className="ef-saved-meta">Saved test case <span>·</span> #{item.id}</p>
                  {(evaluations[item.id]?.length ?? 0) > 0 && (
                      <div className="ef-saved-score-row">
                        {(evaluations[item.id] || []).filter((r) => r.success && r.score != null).map((r) => (
                          <span key={r.provider} className={`ef-saved-score-pill ${providerTheme(r.provider).savedClass}`}><i aria-hidden="true">{providerTheme(r.provider).icon}</i><span>{r.provider}</span><strong>{r.score}<small>/100</small></strong></span>
                        ))}
                      </div>
                    )}
                  <div className="ef-saved-case-actions">
                    {(evaluations[item.id]?.length ?? 0) > 0 && <button type="button" onClick={() => setOpenReportId(openReportId === item.id ? null : item.id)} className="ef-saved-report-button"><span aria-hidden="true">▤</span> {openReportId === item.id ? 'Hide Report' : 'View Report'}</button>}
                    <button type="button" onClick={() => handleEvaluate(item.id)} disabled={runningTestCaseIds.includes(item.id)} className="ef-saved-run-button"><span aria-hidden="true">▷</span> {runningTestCaseIds.includes(item.id) ? 'Running both models…' : 'Run Evaluation'}</button>
                  </div>
                  {evaluationErrors[item.id] && (
                    <p role="alert" className="mt-3 rounded-xl border border-red-300/20 bg-red-300/5 px-3 py-2 text-sm text-red-200">
                      {evaluationErrors[item.id]}
                    </p>
                  )}
                  {(evaluations[item.id]?.length ?? 0) > 0 && openReportId === item.id && (
                    <div className="ef-saved-report-panel">
                      {(() => {
                        const caseResults = evaluations[item.id] || [];
                        const successful = caseResults.filter((result) => result.success && result.score !== null);
                        const comparison = getWinnerReason(caseResults);
                        const winner = comparison && !comparison.isTie ? comparison.flag : null;
                        return (
                          <>
                            <div className="ef-saved-expected-answer"><p className="ef-saved-report-label">Expected Answer</p><p>{item.expected_answer}</p></div>
                            <div className="ef-model-answer-grid grid gap-3">
                              {caseResults.map((result) => {
                                const theme = providerTheme(result.provider);
                                const isWinner = winner === `${result.provider} wins`;
                                return (
                                  <div key={`${result.provider}:${result.model}`} className={`ef-glass-card ef-provider-card ${theme.className} ef-safe-wrap relative min-w-0 rounded-2xl border border-violet-300/15 bg-black/25 p-4`}>
                                    {isWinner && <span className="ef-winner-badge absolute right-3 top-3 px-3 py-1 text-xs font-extrabold">🏆 Winner</span>}
                                    <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 pr-1">
                                      <div>
                                        <p className="text-sm font-bold text-white">{result.provider}</p>
                                        <p className="mt-1 break-all text-[10px] leading-4 text-white/35">{result.model}</p>
                                      </div>
                                      {result?.score !== null && result?.score !== undefined && (
                                        <div className="ef-score-ring mx-auto mt-2" style={{ '--ef-score-angle': `${result.score * 3.6}deg`, '--ef-score-color': 'var(--ef-provider-color)' } as React.CSSProperties}>
                                          <div className="ef-score-ring__inner">
                                            <span className="text-4xl font-black tracking-tight text-white">{result.score}<span className="ml-1 text-base font-medium text-white/45">/100</span></span>
                                            <span className="mt-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-white/45">Score</span>
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                    {result?.success ? (
                                      <>
                                        <div className="ef-markdown-output mt-4 min-w-0 text-sm leading-6 text-white/75">
                                          <ReactMarkdown
                                            remarkPlugins={[remarkGfm]}
                                            components={{
                                              table: ({ children, ...props }) => (
                                                <div className="ef-markdown-table-scroll">
                                                  <table {...props}>{children}</table>
                                                </div>
                                              ),
                                            }}
                                          >
                                            {result.answer || ''}
                                          </ReactMarkdown>
                                        </div>
                                        <p className="mt-3 border-t border-white/10 pt-3 text-xs leading-5 text-cyan-100/70">{result.scoreReason} Latency: {result.latencyMs} ms.</p>
                                      </>
                                    ) : (
                                      <p role="status" className="mt-4 text-sm leading-6 text-amber-200/80">{result?.error || 'No result recorded for this model.'}</p>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                            {comparison ? (
                              <div className={`ef-winner-reason ${comparison.isTie ? 'ef-winner-reason-tie' : ''}`} role="status">
                                {comparison.isTie && <strong className="ef-tie-flag">TIE</strong>}
                                <p><strong>Winner Reason:</strong> {comparison.reason}</p>
                              </div>
                            ) : (
                              <p className="ef-winner-reason ef-winner-reason-pending" role="status"><strong>Winner Reason:</strong> Available when both models return a scored result.</p>
                            )}
                            <p className="mt-3 text-xs leading-5 text-white/40">Scoring is deterministic: expected-answer keyword overlap (85%) plus an answer-length check (15%). It is not an AI-generated judge score.</p>
                          </>
                        );
                      })()}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>

        <section id="benchmark-section" className="relative z-10 mx-auto max-w-6xl px-5 pb-24 sm:px-8" aria-labelledby="benchmark-heading">
          <h2 id="benchmark-heading" className="text-2xl font-bold">Benchmark</h2>
          <p className="mt-2 text-sm text-white/45">Your saved runs by model. Average score and latency use successful scored runs only; failed attempts count toward total runs.</p>
          {benchmarkError && <p role="status" className="mt-3 text-sm text-amber-200/80">{benchmarkError}</p>}
          <div className="ef-benchmark-table-wrap ef-glass-card mt-5 overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.04]">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="border-b border-white/10 text-xs uppercase tracking-wider text-white/40">
                <tr>
                  <th className="px-5 py-4 font-semibold">Model</th>
                  <th className="px-5 py-4 font-semibold">Average score</th>
                  <th className="px-5 py-4 font-semibold">Average latency</th>
                </tr>
              </thead>
              <tbody>
                {displayedBenchmarkModels.filter((m) => m.provider !== 'Cloudflare Workers AI').map((model) => {
                  return (
                    <tr key={model.modelKey} className="border-b border-white/[0.06] last:border-0">
                      <td className="px-5 py-4">
                        <span className="font-semibold text-white/85">{model.provider}</span>
                        <span className="mt-1 block text-xs text-white/35">{model.model}</span>
                        <span className="mt-1 block text-xs text-white/35">{model.scored_runs} scored runs of {model.total_runs}</span>
                      </td>
                      <td className="px-5 py-4 text-violet-200">{model.average_score === null ? '—' : `${Number(model.average_score).toFixed(1)} / 100`}</td>
                      <td className="px-5 py-4 text-cyan-100/80">{model.average_latency_ms === null ? '—' : `${Number(model.average_latency_ms)} ms`}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="ef-benchmark-visuals grid min-w-0 gap-4 lg:grid-cols-[1.65fr_0.85fr]">
            <div className="ef-glass-card min-w-0 rounded-2xl border border-white/10 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-lg font-bold">Score Comparison</h3>
                <p className="text-xs text-white/45">Higher is better · average of saved runs</p>
              </div>
              <div className="ef-horizontal-score-chart mt-5">
                {displayedBenchmarkModels.filter((m) => m.provider !== 'Cloudflare Workers AI').map((item) => {
                  const theme = providerTheme(item.provider);
                  const score = item.average_score === null ? null : Number(item.average_score);
                  return (
                  <div className="ef-horizontal-score-row" key={item.modelKey}>
                    <span className="ef-horizontal-score-label"><i className={`ef-legend-dot ${theme.legendClass}`} />{item.provider} · {item.model}</span>
                    <div className="ef-horizontal-score-track" aria-label={`${item.provider} ${item.model} average score ${score === null ? 'not available' : `${score} out of 100`}`}>
                      {score !== null && <div className="ef-horizontal-score-fill" style={{ width: `${Math.min(100, Math.max(0, score))}%`, background: theme.color, boxShadow: `0 0 18px ${theme.glow}` }} />}
                    </div>
                    <strong className="ef-horizontal-score-value">{score === null ? '—' : score.toFixed(1)}</strong>
                  </div>
                  );
                })}
                {!displayedBenchmarkModels.filter((m) => m.provider !== 'Cloudflare Workers AI').some((item) => item.average_score !== null) && <p className="ef-horizontal-score-empty">No saved scores to chart yet.</p>}
              </div>
              <p className="mt-3 text-xs text-white/35">Average score out of 100 from saved runs</p>
            </div>

            <aside className="ef-glass-card min-w-0 rounded-2xl border border-cyan-300/15 bg-cyan-300/[0.035] p-5 sm:p-6">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-cyan-300/20 bg-cyan-300/10 text-cyan-200" aria-hidden="true">▥</span>
                <h3 className="text-lg font-bold">Key Insight</h3>
              </div>
              <p className="mt-5 break-words text-sm leading-7 text-white/70">{benchmarkInsight}</p>
            </aside>
          </div>
        </section>

          <footer className="ef-dashboard-footer"><p>EvalForge AI · Dashboard</p><p>Built for transparent AI model evaluation. Create and manage your private test cases.</p></footer>
        </div>
      </div>
    </main>
  );
}
