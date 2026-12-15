'use client';

import { FormEvent, useEffect, useState } from 'react';

type TestCase = { id: number; question: string; expected_answer: string; category: string; created_at: string };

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

  async function loadTestCases() {
    try {
      const res = await fetch('/api/test-cases');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Load failed');
      setTestCases(data.testCases || []);
    } catch {
      setNotice('Database se list load nahi hui. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadTestCases(); }, []);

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
        <a href="#top" className="flex items-center gap-3" aria-label="EvalForge AI home">
          <span className="grid h-10 w-10 place-items-center rounded-xl border border-white/15 bg-white/10 text-lg font-black shadow-[0_0_30px_rgba(139,92,246,0.25)]">E</span>
          <span className="text-sm font-bold tracking-tight sm:text-base">EvalForge <span className="text-violet-300">AI</span></span>
        </a>
        <span className="rounded-full border border-amber-300/20 bg-amber-300/5 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-amber-200/80">Step 1 · UI preview</span>
      </nav>

      <section id="top" className="relative z-10 mx-auto max-w-6xl px-5 pb-20 pt-12 sm:px-8 sm:pt-20 lg:pb-28">
        <div className="max-w-3xl">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-violet-300/20 bg-violet-300/5 px-3 py-2 text-xs font-semibold text-violet-200"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_10px_#34d399]" /> AI agent evaluation, made clear</div>
          <h1 className="text-5xl font-black leading-[0.95] tracking-[-0.06em] sm:text-7xl lg:text-8xl">EvalForge <span className="bg-gradient-to-r from-violet-300 via-fuchsia-300 to-cyan-300 bg-clip-text text-transparent">AI</span></h1>
          <p className="mt-6 text-xl font-semibold tracking-tight text-white/80 sm:text-2xl">Test. Score. Compare AI Models.</p>
          <p className="mt-5 max-w-2xl text-sm leading-7 text-white/45 sm:text-base">The focused workspace for creating repeatable AI test cases. Give two models the same challenge, then turn their answers into a clear, evidence-based score report.</p>
          <div className="mt-8 flex flex-wrap items-center gap-3 text-xs text-white/40"><span className="rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2">No API keys in Step 1</span><span className="rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2">No data saved yet</span><span className="rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2">Neon + models in later steps</span></div>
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

        <aside className="lg:pt-14">
          <div className="rounded-3xl border border-cyan-300/15 bg-gradient-to-br from-cyan-300/[0.07] to-violet-500/[0.07] p-6 sm:p-7"><div className="flex items-center justify-between"><span className="rounded-full border border-cyan-300/20 bg-cyan-300/5 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-cyan-200">Sample - Demo Only</span><span className="text-xs text-white/30">Not saved</span></div><h3 className="mt-7 text-xl font-bold leading-7">What makes a good test case?</h3><p className="mt-3 text-sm leading-6 text-white/45">A focused question, a fair expected answer, and a category that helps you organize future evaluations.</p><div className="mt-7 space-y-4 rounded-2xl border border-white/10 bg-black/20 p-4"><div><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/30">Question</p><p className="mt-2 text-sm leading-6 text-white/75">Explain the difference between authentication and authorization.</p></div><div><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/30">Expected answer</p><p className="mt-2 text-sm leading-6 text-white/75">Authentication verifies identity; authorization checks permissions.</p></div><div className="flex items-center justify-between border-t border-white/10 pt-4 text-xs"><span className="text-white/35">Category</span><span className="rounded-md bg-white/10 px-2 py-1 text-white/65">General</span></div></div><p className="mt-5 text-xs leading-5 text-white/30">This is sample content only. No AI response or score is shown in Step 1.</p></div>
        </aside>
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
                </article>
              ))}
            </div>
          )}
        </section>

      <footer className="relative z-10 border-t border-white/10 px-5 py-7 text-center text-xs text-white/30 sm:px-8"><p>EvalForge AI · Step 2 · Save, list and delete</p><p className="mt-2">Built for transparent AI model evaluation. More capabilities arrive in the next steps.</p></footer>
    </main>
  );
}
