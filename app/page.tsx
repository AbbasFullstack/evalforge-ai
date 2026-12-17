import Link from 'next/link';
import Image from 'next/image';
import { UserButton } from '@clerk/nextjs';
import { auth } from '@clerk/nextjs/server';

const workflow = [
  { number: '01', icon: '✦', title: 'Create Test Case', description: 'Give every model the same question and a clear expected answer.' },
  { number: '02', icon: '⇄', title: 'Run on 2 Models', description: 'Compare responses side by side with a consistent evaluation flow.' },
  { number: '03', icon: '◎', title: 'Get Score Report', description: 'See which answer performed better and why it earned the score.' },
];

export default async function Home() {
  const { userId } = await auth();

  return (
    <main className="ef-app-shell ef-landing-page min-h-screen overflow-hidden text-white">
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
        {userId ? (
          <div className="flex items-center gap-4">
            <Link href="/dashboard" className="rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-500 px-4 py-2.5 text-sm font-bold transition hover:opacity-90">Open Dashboard</Link>
            <UserButton />
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <Link href="/sign-in" className="rounded-xl border border-white/15 px-4 py-2.5 text-sm font-semibold text-white/80 transition hover:border-violet-300/40 hover:text-white">Sign In</Link>
            <Link href="/sign-up" className="rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-500 px-4 py-2.5 text-sm font-bold shadow-lg shadow-violet-900/30 transition hover:opacity-90">Sign Up</Link>
          </div>
        )}
      </nav>

      <section className="ef-landing-hero relative z-10 mx-auto max-w-6xl px-5 pb-8 pt-12 sm:px-8 sm:pt-16">
        <div className="ef-landing-crystal" aria-hidden="true"><Image src="/images/aurora-ai-crystal.webp" alt="" width={900} height={1200} priority /></div>
        <div className="max-w-3xl">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-violet-300/20 bg-violet-300/5 px-3 py-2 text-xs font-semibold text-violet-200"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_10px_#34d399]" /> AI model evaluation, made clear</div>
          <h1 className="text-5xl font-black leading-[0.95] tracking-[-0.06em] sm:text-7xl lg:text-8xl">EvalForge <span className="bg-gradient-to-r from-violet-300 via-fuchsia-300 to-cyan-300 bg-clip-text text-transparent">AI</span></h1>
          <p className="mt-6 text-xl font-semibold tracking-tight text-white/80 sm:text-2xl">Test. Score. Compare AI Models.</p>
          <p className="mt-5 max-w-2xl text-sm leading-7 text-white/45 sm:text-base">A focused workspace for repeatable AI test cases. Give models the same challenge and evaluate their answers consistently.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            {userId ? (
              <Link href="/dashboard" className="rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-500 px-6 py-3.5 text-sm font-bold shadow-lg shadow-violet-900/30 transition hover:scale-[1.02]">Open Dashboard</Link>
            ) : (
              <>
                <Link href="/sign-in" className="rounded-xl border border-white/15 bg-white/[0.04] px-6 py-3.5 text-sm font-bold transition hover:border-violet-300/40">Sign In</Link>
                <Link href="/sign-up" className="rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-500 px-6 py-3.5 text-sm font-bold shadow-lg shadow-violet-900/30 transition hover:scale-[1.02]">Sign Up</Link>
              </>
            )}
          </div>
        </div>

        <div className="ef-workflow-grid mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
          {workflow.map((item) => (
          <article key={item.number} className="ef-glass-card group relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.045] p-6 backdrop-blur-xl transition hover:-translate-y-1 hover:border-violet-300/30 hover:bg-white/[0.07]">
              <div className="absolute right-5 top-5 text-4xl font-black text-white/[0.05]">{item.number}</div>
              <div className="mb-8 grid h-11 w-11 place-items-center rounded-xl border border-violet-300/20 bg-gradient-to-br from-violet-500/25 to-cyan-400/10 text-xl text-violet-200">{item.icon}</div>
              <h2 className="text-base font-bold">{item.title}</h2>
              <p className="mt-3 text-sm leading-6 text-white/45">{item.description}</p>
            </article>
          ))}
        </div>
      </section>

      <footer className="relative z-10 border-t border-white/10 px-5 py-7 text-center text-xs text-white/30 sm:px-8">EvalForge AI</footer>
    </main>
  );
}
