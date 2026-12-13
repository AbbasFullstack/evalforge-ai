# EvalForge AI

**Test. Score. Compare AI Models.**

EvalForge AI is an AI agent evaluation platform concept. A user creates a repeatable question with an expected answer, sends the same test to two AI models, and receives a transparent comparison and score report.

## Step 1 Status

Step 1 is a responsive UI foundation only:

- Premium dark landing page
- Three-part workflow overview: Create Test Case, Run on 2 Models, Get Score Report
- Test case form with Question, Expected Answer, and Category fields
- Sample test case clearly labeled **Sample - Demo Only**
- Save button intentionally shows **Coming in Step 2**

No test cases are saved yet. No AI model is called. No score is calculated. No API key is required or used in this step.

## One-Week Plan

1. **Step 1 — UI foundation:** create the responsive product shell and test-case form.
2. **Step 2 — Test case storage:** add a Neon database schema and save/list/delete test cases.
3. **Step 3 — Model runner:** call Groq and OpenRouter with the same prompt and expected answer.
4. **Step 4 — Evaluation engine:** calculate transparent scores and capture reasons/evidence.
5. **Step 5 — Reports:** build side-by-side model results and a useful score report.
6. **Step 6 — QA and safety:** add validation, error states, rate limits, and test coverage.
7. **Step 7 — Portfolio polish:** documentation, screenshots, deployment, and final live verification.

## Tech Stack

| Layer | Step 1 choice |
| --- | --- |
| Framework | Next.js App Router |
| Language | TypeScript |
| Styling | Tailwind CSS v4 |
| UI state | React client state only |
| Database | Planned for Step 2: Neon PostgreSQL |
| AI providers | Planned for later: Groq and OpenRouter |

## Run Locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Checks

```bash
npm run lint
npm run typecheck
npm run build
```

## Repository Structure

```text
app/
├── globals.css    # Global dark theme and Tailwind entry
├── layout.tsx     # Metadata and root layout
└── page.tsx       # Step 1 landing page and UI-only form
```

## Safety and Honesty

EvalForge AI is not yet connected to AI providers or a database. Step 1 uses no credentials and does not persist anything. Future provider keys must remain server-side and must never be committed to this repository.

## Status

**Step 1 — UI foundation complete.**

Built by Abbas Hussain.
