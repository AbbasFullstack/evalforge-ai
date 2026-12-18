import Link from 'next/link';
import Image from 'next/image';
import { UserButton } from '@clerk/nextjs';
import { auth } from '@clerk/nextjs/server';

const features = [
  {
    icon: '▥',
    title: 'Model Comparison',
    description: 'Compare two selected models with real answers, scores, and latency.',
    href: '#how-it-works',
    accent: 'ef-landing-feature-violet',
  },
  {
    icon: '↗',
    title: 'Benchmark',
    description: 'Review average scores and response times from your saved runs.',
    href: '#how-it-works',
    accent: 'ef-landing-feature-blue',
  },
  {
    icon: '✧',
    title: 'AI Agent',
    description: 'Create one API performance test and save a concise model report.',
    href: '#how-it-works',
    accent: 'ef-landing-feature-pink',
  },
];

export default async function Home() {
  const { userId } = await auth();

  return (
    <main className="ef-app-shell ef-landing-page min-h-screen overflow-hidden text-white">
      <div className="ef-landing-aurora pointer-events-none fixed inset-0" aria-hidden="true" />

      <nav className="ef-landing-nav relative z-10 mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8 sm:py-6">
        <Link href="/" className="ef-landing-brand" aria-label="EvalForge AI home">
          <span className="ef-landing-brand-crystal"><Image src="/images/aurora-ai-crystal.webp" alt="" width={900} height={1200} priority /></span>
          <span><strong>EvalForge <i>AI</i></strong><small>A U R O R A&nbsp; L A B</small></span>
        </Link>
        {userId ? (
          <div className="flex items-center gap-4">
            <Link href="/dashboard" className="ef-landing-nav-cta">Open Dashboard <span aria-hidden="true">→</span></Link>
            <UserButton />
          </div>
        ) : (
          <Link href="/sign-in" className="ef-landing-nav-signin">Sign In</Link>
        )}
      </nav>

      <section className="ef-landing-hero relative z-10 mx-auto max-w-7xl px-5 pb-9 pt-7 sm:px-8 sm:pb-14 sm:pt-12">
        <div className="ef-landing-hero-grid">
          <div className="ef-landing-copy">
            <div className="ef-landing-kicker"><span aria-hidden="true">✦</span> Aurora Lab <i>·</i> Real model comparisons</div>
            <h1>Evaluate AI<br /><span>Models. Compare.</span><br />Decide.</h1>
            <p className="ef-landing-tagline">Test. Score. Compare AI Models.</p>
            <p className="ef-landing-description">Compare two models on the same saved test case with transparent scores and real response latency.</p>
            <div className="ef-landing-actions">
              {userId ? (
                <Link href="/dashboard" className="ef-landing-primary">Open Dashboard <span aria-hidden="true">→</span></Link>
              ) : (
                <>
                  <Link href="/sign-up" className="ef-landing-primary">Create your account <span aria-hidden="true">→</span></Link>
                  <Link href="/sign-in" className="ef-landing-secondary"><span aria-hidden="true">♙</span> Sign In</Link>
                </>
              )}
            </div>
            <p className="ef-landing-note"><span aria-hidden="true">◈</span> Your saved test cases and evaluation results stay in your account.</p>
          </div>

          <div className="ef-landing-crystal-scene" aria-hidden="true">
            <div className="ef-landing-crystal-aura" />
            <div className="ef-landing-crystal-orbit ef-landing-crystal-orbit-a" />
            <div className="ef-landing-crystal-orbit ef-landing-crystal-orbit-b" />
            <div className="ef-landing-crystal-floor" />
            <Image src="/images/aurora-ai-crystal.webp" alt="" width={900} height={1200} priority />
            <span>AI</span>
          </div>
        </div>

        <section id="how-it-works" className="ef-landing-features" aria-labelledby="landing-features-title">
          <div className="ef-landing-section-heading">
            <p>BUILT FOR</p>
            <h2 id="landing-features-title">Smarter AI decisions</h2>
          </div>
          <div className="ef-landing-feature-list">
            {features.map((feature) => (
              <Link key={feature.title} href={userId ? `/dashboard${feature.title === 'AI Agent' ? '#agent-section' : feature.title === 'Benchmark' ? '#benchmark-section' : '#saved-cases'}` : '/sign-up'} className={`ef-landing-feature ${feature.accent}`}>
                <span className="ef-landing-feature-icon" aria-hidden="true">{feature.icon}</span>
                <span className="ef-landing-feature-copy"><strong>{feature.title}</strong><small>{feature.description}</small></span>
                <span className="ef-landing-feature-arrow" aria-hidden="true">›</span>
              </Link>
            ))}
          </div>
        </section>
      </section>

      <footer className="ef-landing-footer relative z-10">EvalForge AI <span>·</span> Aurora Lab</footer>
    </main>
  );
}
