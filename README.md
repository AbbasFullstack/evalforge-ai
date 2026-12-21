<div align="center">

# ⚡ EvalForge AI

### Test. Score. Compare AI Models.

**Run the same test on two AI models, then see a transparent score report.**

[[Live Demo](https://img.shields.io/badge/Live_Demo-Open_App-7C3AED?style=for-the-badge)](https://evalforge-ai-iota.vercel.app)
[[Next.js](https://img.shields.io/badge/Next.js-App_Router-000000?style=for-the-badge&logo=nextdotjs)](https://nextjs.org)
[[TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[[Neon](https://img.shields.io/badge/Neon-PostgreSQL-00E599?style=for-the-badge)](https://neon.tech)

</div>

---

## 🎯 What is EvalForge AI?

EvalForge AI is a live AI model evaluation platform. You create a repeatable test case with a question and an expected answer, run it on **two models from different providers**, and get a side-by-side report with scores, latency, and evidence.

No guessing which model is better. **Test it, score it, prove it.**

## ✨ Live Features

- 🧪 **Test Cases** — create, save, list, and delete repeatable test cases
- 🤖 **Two-Model Runs** — same prompt sent to 2 models from different providers
- 📊 **Transparent Scoring** — clear score report with reasons and evidence
- ⏱️ **Latency Tracking** — response time captured for every run, including failed runs
- 💾 **Saved Results** — test cases and history persist in Neon PostgreSQL
- 🔐 **Sign In / Sign Up** — your workspace stays yours after refresh
- 🌙 **Premium Dark UI** — landing page, dashboard, and saved test cases
- 🛡️ **Server-Side Keys** — provider API keys never reach the browser

## 🔄 How It Works

1. **Create** a test case: question, expected answer, category
2. **Pick** two models from two different providers
3. **Run** the same test on both models
4. **Compare** scores, latency, and evidence side by side
5. **Save** the result and repeat anytime

## 🛠️ Tech Stack

| Layer | Choice |
|---|---|
| Framework | Next.js (App Router) |
| Language | TypeScript |
| Styling | Tailwind CSS v4 |
| Database | Neon PostgreSQL |
| AI Providers | Multiple providers, server-side only |
| Deployment | Vercel |

## 🚀 Run Locally

```bash
npm install
npm run dev
```

Open http://localhost:3000

## ✅ Checks

```bash
npm run lint
npm run typecheck
npm run build
```

## 🔒 Safety and Honesty

- API keys stay server-side and are never committed to this repository
- Scores show their reasons, not just a number
- Failed runs are reported honestly, with latency still recorded

## 🗺️ Roadmap

- [ ] Close Call flag when scores differ by 2 points or less
- [ ] More evaluation categories
- [ ] Weekly feature upgrades

---

<div align="center">

**Built by Abbas Hussain** · Quality over quantity

</div>
