import { neon } from "@neondatabase/serverless";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is missing");
}

export const sql = neon(process.env.DATABASE_URL);

export async function ensureTable() {
  await sql`
    CREATE TABLE IF NOT EXISTS test_cases (
      id SERIAL PRIMARY KEY,
      question TEXT NOT NULL,
      expected_answer TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'General',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`ALTER TABLE test_cases ADD COLUMN IF NOT EXISTS user_id TEXT`;
}

export async function ensureEvaluationResultsTable() {
  await sql`
    CREATE TABLE IF NOT EXISTS evaluation_results (
      id SERIAL PRIMARY KEY,
      user_id TEXT NOT NULL,
      test_case_id INTEGER NOT NULL,
      model TEXT NOT NULL,
      answer TEXT,
      score INTEGER CHECK (score IS NULL OR (score >= 0 AND score <= 100)),
      score_reason TEXT,
      latency_ms INTEGER NOT NULL,
      error TEXT,
      run_id TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`ALTER TABLE evaluation_results ADD COLUMN IF NOT EXISTS run_id TEXT`;
}

export async function ensureAgentRunsTable() {
  await sql`
    CREATE TABLE IF NOT EXISTS agent_runs (
      id SERIAL PRIMARY KEY,
      user_id TEXT NOT NULL,
      test_case_id INTEGER NOT NULL,
      winner TEXT,
      summary TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
}
