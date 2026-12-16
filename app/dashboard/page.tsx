'use client';

import { FormEvent, useEffect, useState } from 'react';
import { UserButton } from '@clerk/nextjs';
import Link from 'next/link';

type TestCase = { id: number; question: string; expected_answer: string; category: string; created_at: string };
type EvaluationResult = {
  testCaseId: number;
  provider: string;
  model: string;
  success: boolean;
  answer: string | null;
  score: number | null;
  scoreReason: string | null;
  latencyMs: number;
  error: string | null;
};
type BenchmarkRow = {
  model: string;
  average_score: number | null;
  average_latency_ms: number | null;
  scored_runs: number;
  total_runs: number;
};

const benchmarkModels = [
  { provider: 'Groq', model: 'openai/gpt-oss-120b' },
  { provider: 'OpenRouter', model: 'nvidia/nemotron-3-super-120b-a12b' },
];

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
  const [benchmark, setBenchmark] = useState<BenchmarkRow[]>([]);
  const [benchmarkError, setBenchmarkError] = useState('');
  const [runningTestCaseIds, setRunningTestCaseIds] = useState<number[]>([]);
  const [evaluationErrors, setEvaluationErrors] = useState<Record<number, string>>({});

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
      })
      .catch(() => {
        if (active) setBenchmarkError('Benchmark history could not be loaded.');
      });
    return () => { active = false; };
  }, []);

  async function handleEvaluate(testCaseId: number) {
    setRunningTestCaseIds((current) => [...current, testCaseId]);
    setEvaluationErrors((current) => ({ ...current, [testCaseId]: '' }));
    try {
      const response = await fetch('/api/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ test_case_id: testCaseId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Evaluation failed.');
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

  return (
    <main className="min-h-screen overflow-hidden bg-[#070708] text-white">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -left-40 -top-40 h-[520px] w-[520px] rounded-full bg-violet-600/20 blur-[140px]" />
        <div className="absolute right-[-180px] top-[30%] h-[480px] w-[480px] rounded-full bg-cyan-500/10 blur-[140px]" />
        <div className="absolute bottom-[-220px] left-[25%] h-[500px] w-[500px] rounded-full bg-fuchsia-500/10 blur-[160px]" />
        <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.025)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.025)_1px,transparent_1px)] bg-[size:56px_56px]" />
      </div>

      <nav className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-5 py-6 sm:px-8">
        <Link href="/" className="flex items-center gap-3" aria-label="EvalForge AI home">
          <span className="grid h-10 w-10 place-items-center rounded-xl border border-white/15 bg-white/10 text-lg font-black shadow-[0_0_30px_rgba(139,92,246,0.25)]">E</span>
          <span className="text-sm font-bold tracking-tight sm:text-base">EvalForge <span className="text-violet-300">AI</span></span>
        </Link>
        <UserButton />
      </nav>

      <section id="top" className="relative z-10 mx-auto max-w-6xl px-5 pb-20 pt-12 sm:px-8 sm:pt-20 lg:pb-28">
        <div className="max-w-3xl">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-violet-300/20 bg-violet-300/5 px-3 py-2 text-xs font-semibold text-violet-200"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_10px_#34d399]" /> AI model evaluation, made clear</div>
          <h1 className="text-5xl font-black leading-[0.95] tracking-[-0.06em] sm:text-7xl lg:text-8xl">EvalForge <span className="bg-gradient-to-r from-violet-300 via-fuchsia-300 to-cyan-300 bg-clip-text text-transparent">AI</span></h1>
          <p className="mt-6 text-xl font-semibold tracking-tight text-white/80 sm:text-2xl">Test. Score. Compare AI Models.</p>
          <p className="mt-5 max-w-2xl text-sm leading-7 text-white/45 sm:text-base">Your workspace for creating repeatable AI test cases. Give models the same challenge and evaluate their answers consistently.</p>
        </div>

        <div className="mt-16 grid gap-4 md:grid-cols-3">
          {workflow.map((item) => (
            <article key={item.number} className="group relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.045] p-6 backdrop-blur-xl transition hover:-translate-y-1 hover:border-violet-300/30 hover:bg-white/[0.07]">
              <div className="absolute right-5 top-5 text-4xl font-black text-white/[0.05]">{item.number}</div>
              <div className="mb-8 grid h-11 w-11 place-items-center rounded-xl border border-violet-300/20 bg-gradient-to-br from-violet-500/25 to-cyan-400/10 text-xl text-violet-200">{item.icon}</div>
              <h2 className="text-base font-bold">{item.title}</h2>
              <p className="mt-3 text-sm leading-6 text-white/45">{item.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="create" className="relative z-10 mx-auto grid max-w-6xl gap-8 px-5 pb-24 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:gap-12">
        <div>
          <div className="mb-7 flex items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-violet-300">Start the benchmark</p><h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Create a test case</h2></div><span className="hidden rounded-full border border-white/10 px-3 py-1 text-[10px] text-white/35 sm:block">Step 2 · Neon connected</span></div>
          <form onSubmit={handleSubmit} className="rounded-3xl border border-white/10 bg-white/[0.04] p-5 shadow-2xl shadow-violet-950/20 sm:p-7">
            <label className="block text-sm font-semibold text-white/80" htmlFor="question">Question</label>
            <textarea id="question" value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="e.g. Explain why caching improves API performance..." className="mt-3 min-h-36 w-full resize-y rounded-2xl border border-white/10 bg-black/25 px-4 py-4 text-sm leading-6 text-white outline-none transition placeholder:text-white/25 focus:border-violet-300/50 focus:ring-4 focus:ring-violet-500/10" />
            <label className="mt-6 block text-sm font-semibold text-white/80" htmlFor="expected-answer">Expected answer</label>
            <textarea id="expected-answer" value={expectedAnswer} onChange={(event) => setExpectedAnswer(event.target.value)} placeholder="Write the key points a strong answer should include..." className="mt-3 min-h-36 w-full resize-y rounded-2xl border border-white/10 bg-black/25 px-4 py-4 text-sm leading-6 text-white outline-none transition placeholder:text-white/25 focus:border-violet-300/50 focus:ring-4 focus:ring-violet-500/10" />
            <div className="mt-6 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end"><div><label className="block text-sm font-semibold text-white/80" htmlFor="category">Category</label><select id="category" value={category} onChange={(event) => setCategory(event.target.value)} className="mt-3 w-full appearance-none rounded-xl border border-white/10 bg-[#111115] px-4 py-3 text-sm text-white outline-none focus:border-violet-300/50"><option>General</option><option>Coding</option><option>Math</option><option>Reasoning</option></select></div><button type="submit" className="rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-500 px-6 py-3.5 text-sm font-bold shadow-lg shadow-violet-900/30 transition hover:scale-[1.02] hover:shadow-violet-500/20 active:scale-[0.98]">{saving ? 'Saving...' : 'Save Test Case'}</button></div>
            {notice && <p role="status" className="mt-5 rounded-xl border border-emerald-300/20 bg-emerald-300/5 px-4 py-3 text-sm leading-6 text-emerald-200">{notice}</p>}
          </form>
        </div>

      </section>


        <section className="relative z-10 mx-auto max-w-6xl px-5 pb-24 sm:px-8">
          <h2 className="text-2xl font-bold">Saved Test Cases</h2>
          <p className="mt-2 text-sm text-white/45">Real data from Neon. Refresh the page, ye list phir bhi rahegi.</p>
          {loading ? (
            <p className="mt-6 text-sm text-white/50">Loading...</p>
          ) : testCases.length === 0 ? (
            <p className="mt-6 rounded-2xl border border-white/10 bg-white/[0.04] p-5 text-sm text-white/50">Abhi koi test case saved nahi hai. Upar form se pehla save karo.</p>
          ) : (
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {testCases.map((item) => (
                <article key={item.id} className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="rounded-md bg-violet-500/20 px-2 py-1 text-xs text-violet-200">{item.category}</span>
                    <button onClick={() => handleDelete(item.id)} className="rounded-md border border-red-300/20 px-3 py-1 text-xs text-red-200">Delete</button>
                  </div>
                  <p className="mt-4 text-sm font-semibold leading-6">{item.question}</p>
                  <p className="mt-2 text-sm leading-6 text-white/55">{item.expected_answer}</p>
                  <button
                    type="button"
                    onClick={() => handleEvaluate(item.id)}
                    disabled={runningTestCaseIds.includes(item.id)}
                    className="mt-5 rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-500 px-4 py-2.5 text-sm font-bold shadow-lg shadow-violet-900/20 transition hover:opacity-90 disabled:cursor-wait disabled:opacity-50"
                  >
                    {runningTestCaseIds.includes(item.id) ? 'Running both models…' : 'Run Evaluation'}
                  </button>
                  {evaluationErrors[item.id] && (
                    <p role="alert" className="mt-3 rounded-xl border border-red-300/20 bg-red-300/5 px-3 py-2 text-sm text-red-200">
                      {evaluationErrors[item.id]}
                    </p>
                  )}
                  {(evaluations[item.id]?.length ?? 0) > 0 && (
                    <div className="mt-5 border-t border-white/10 pt-5">
                      {(() => {
                        const caseResults = evaluations[item.id] || [];
                        const successful = caseResults.filter((result) => result.success && result.score !== null);
                        const winner = successful.length === 2
                          ? successful[0].score === successful[1].score
                            ? 'Tie — equal scores'
                            : `${successful[0].score! > successful[1].score! ? successful[0].provider : successful[1].provider} wins`
                          : null;
                        return (
                          <>
                            <div className="grid gap-3 md:grid-cols-2">
                              {benchmarkModels.map((model) => {
                                const result = caseResults.find((candidate) => candidate.provider === model.provider);
                                return (
                                  <div key={model.model} className="rounded-2xl border border-violet-300/15 bg-black/25 p-4">
                                    <div className="flex items-start justify-between gap-3">
                                      <div>
                                        <p className="text-sm font-bold text-white">{model.provider}</p>
                                        <p className="mt-1 break-all text-[10px] leading-4 text-white/35">{model.model}</p>
                                      </div>
                                      {result?.score !== null && result?.score !== undefined && (
                                        <span className="shrink-0 rounded-lg border border-violet-300/20 bg-violet-300/10 px-2.5 py-1.5 text-sm font-bold text-violet-200">{result.score}/100</span>
                                      )}
                                    </div>
                                    {result?.success ? (
                                      <>
                                        <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-white/75">{result.answer}</p>
                                        <p className="mt-3 border-t border-white/10 pt-3 text-xs leading-5 text-cyan-100/70">{result.scoreReason} Latency: {result.latencyMs} ms.</p>
                                      </>
                                    ) : (
                                      <p role="status" className="mt-4 text-sm leading-6 text-amber-200/80">{result?.error || 'No result recorded for this model.'}</p>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                            {winner && <p className="mt-4 rounded-xl border border-emerald-300/20 bg-emerald-300/5 px-4 py-3 text-sm font-semibold text-emerald-200">Winner: {winner}</p>}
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

        <section className="relative z-10 mx-auto max-w-6xl px-5 pb-24 sm:px-8" aria-labelledby="benchmark-heading">
          <h2 id="benchmark-heading" className="text-2xl font-bold">Benchmark</h2>
          <p className="mt-2 text-sm text-white/45">Your saved runs by model. Measured provider requests, including failures, count toward latency; missing-key checks do not.</p>
          {benchmarkError && <p role="status" className="mt-3 text-sm text-amber-200/80">{benchmarkError}</p>}
          <div className="mt-5 overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.04]">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="border-b border-white/10 text-xs uppercase tracking-wider text-white/40">
                <tr>
                  <th className="px-5 py-4 font-semibold">Model</th>
                  <th className="px-5 py-4 font-semibold">Average score</th>
                  <th className="px-5 py-4 font-semibold">Average latency</th>
                </tr>
              </thead>
              <tbody>
                {benchmarkModels.map((model) => {
                  const row = benchmark.find((entry) => entry.model === model.model);
                  return (
                    <tr key={model.model} className="border-b border-white/[0.06] last:border-0">
                      <td className="px-5 py-4">
                        <span className="font-semibold text-white/85">{model.provider}</span>
                        <span className="mt-1 block text-xs text-white/35">{model.model}</span>
                      </td>
                      <td className="px-5 py-4 text-violet-200">{row?.average_score === null || row?.average_score === undefined ? '—' : `${Number(row.average_score).toFixed(1)} / 100`}</td>
                      <td className="px-5 py-4 text-cyan-100/80">{row?.average_latency_ms === null || row?.average_latency_ms === undefined ? '—' : `${Number(row.average_latency_ms)} ms`}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

      <footer className="relative z-10 border-t border-white/10 px-5 py-7 text-center text-xs text-white/30 sm:px-8"><p>EvalForge AI · Dashboard</p><p className="mt-2">Built for transparent AI model evaluation. Create and manage your private test cases.</p></footer>
    </main>
  );
}
