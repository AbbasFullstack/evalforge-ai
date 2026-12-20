import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { ensureEvaluationResultsTable, ensureTable, sql } from '../../../lib/db';
import { evaluateWithModel, type EvaluationAttempt } from '../../../lib/evaluation';
import { getSelectedModelConfig, isAllowedProvider, parseStoredModelKey, storedModelKey, type ProviderName } from '../../../lib/provider-catalog';
import { buildEvaluationRows, createEvaluationRunId, selectLatestCompletePair } from '../../../lib/evaluation-runs.mjs';

type EvaluationResultRow = {
  id: number;
  run_id: string | null;
  test_case_id: number;
  model: string;
  answer: string | null;
  score: number | null;
  score_reason: string | null;
  latency_ms: number;
  error: string | null;
  created_at: string;
};

function formatAttempt(row: Pick<EvaluationResultRow, 'id' | 'run_id' | 'test_case_id' | 'model' | 'answer' | 'score' | 'score_reason' | 'latency_ms' | 'error' | 'created_at'>) {
  const parsed = parseStoredModelKey(row.model);
  return {
    runId: row.run_id,
    id: row.id,
    testCaseId: row.test_case_id,
    createdAt: row.created_at,
    provider: parsed.provider,
    model: parsed.model,
    success: row.score !== null && row.error === null,
    answer: row.answer,
    score: row.score,
    scoreReason: row.score_reason,
    latencyMs: row.latency_ms,
    error: row.error,
  };
}

async function getBenchmark(userId: string) {
  const rows = await sql`
    SELECT
      model,
      ROUND(AVG(score)::numeric, 1)::float AS average_score,
      ROUND(AVG(CASE WHEN score IS NOT NULL AND error IS NULL AND latency_ms > 0 THEN latency_ms END))::integer AS average_latency_ms,
      COUNT(score)::integer AS scored_runs,
      COUNT(*)::integer AS total_runs
    FROM evaluation_results
    WHERE user_id = ${userId}
    GROUP BY model
    ORDER BY model
  `;
  type BenchmarkRow = { model: string; provider: ProviderName; modelKey: string; average_score: number | null; average_latency_ms: number | null; scored_runs: number; total_runs: number };
  const merged = new Map<string, BenchmarkRow>();
  for (const row of rows as unknown as Array<{ model: string; average_score: number | null; average_latency_ms: number | null; scored_runs: number; total_runs: number }>) {
    const parsed = parseStoredModelKey(row.model);
    // Historical runs saved "gpt-oss-120b"; newer runs save "openai/gpt-oss-120b".
    // Group aliases of the same model within one provider into a single row.
    const baseModel = parsed.model.toLowerCase().replace(/:free$/, '').replace(/^openai\/(gpt-oss-.*)$/, '$1');
    const key = `${parsed.provider}::${baseModel}`;
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, { ...row, provider: parsed.provider, model: parsed.model, modelKey: storedModelKey(parsed.provider, parsed.model) });
      continue;
    }
    const scoredRuns = existing.scored_runs + row.scored_runs;
    const weighted = (a: number | null, b: number | null) =>
      scoredRuns === 0 || (a === null && b === null)
        ? null
        : ((a ?? 0) * existing.scored_runs + (b ?? 0) * row.scored_runs) / scoredRuns;
    const averageScore = weighted(existing.average_score, row.average_score);
    const averageLatency = weighted(existing.average_latency_ms, row.average_latency_ms);
    const displayModel = [existing.model, parsed.model].includes('openai/gpt-oss-120b') ? 'openai/gpt-oss-120b' : existing.model;
    merged.set(key, {
      ...existing,
      model: displayModel,
      modelKey: storedModelKey(existing.provider, displayModel),
      average_score: averageScore === null ? null : Math.round(averageScore * 10) / 10,
      average_latency_ms: averageLatency === null ? null : Math.round(averageLatency),
      scored_runs: scoredRuns,
      total_runs: existing.total_runs + row.total_runs,
    });
  }
  return [...merged.values()];
}

type SelectedSlot = { provider: ProviderName; model: string };

function parseSlot(value: unknown): SelectedSlot | null {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as { provider?: unknown; model?: unknown };
  if (!isAllowedProvider(candidate.provider) || typeof candidate.model !== 'string' || candidate.model.trim().length === 0) return null;
  return { provider: candidate.provider, model: candidate.model.trim() };
}

export async function GET() {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    await ensureEvaluationResultsTable();
    const [benchmark, savedRows] = await Promise.all([
      getBenchmark(userId),
      sql`
        SELECT id, run_id, test_case_id, model, answer, score, score_reason, latency_ms, error, created_at
        FROM evaluation_results
        WHERE user_id = ${userId} AND run_id IS NOT NULL
        ORDER BY test_case_id, created_at DESC, id DESC
      `,
    ]);

    const rowsByTestCase = new Map<number, EvaluationResultRow[]>();
    for (const row of savedRows as unknown as EvaluationResultRow[]) {
      const group = rowsByTestCase.get(row.test_case_id) || [];
      group.push(row);
      rowsByTestCase.set(row.test_case_id, group);
    }
    const latestResults = [...rowsByTestCase.values()]
      .flatMap((rows) => selectLatestCompletePair(rows))
      .map(formatAttempt);

    return NextResponse.json({ benchmark, latestResults });
  } catch {
    return NextResponse.json({ error: 'Could not load evaluation results.' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let testCaseId: number;
  let slotA: SelectedSlot | null;
  let slotB: SelectedSlot | null;
  try {
    const body = await request.json();
    testCaseId = Number(body.test_case_id);
    slotA = parseSlot(body.slot_a);
    slotB = parseSlot(body.slot_b);
  } catch {
    return NextResponse.json({ error: 'A valid test_case_id and two selected model slots are required.' }, { status: 400 });
  }

  if (!Number.isSafeInteger(testCaseId) || testCaseId < 1) {
    return NextResponse.json({ error: 'A valid test_case_id is required.' }, { status: 400 });
  }
  if (!slotA || !slotB) {
    return NextResponse.json({ error: 'Choose a provider and a model for both Slot A and Slot B.' }, { status: 400 });
  }
  if (slotA.provider === slotB.provider) {
    return NextResponse.json({ error: 'Slot A and Slot B must use different providers.' }, { status: 400 });
  }

  try {
    const [configA, configB] = await Promise.all([
      getSelectedModelConfig(slotA.provider, slotA.model),
      getSelectedModelConfig(slotB.provider, slotB.model),
    ]);
    if (!configA || !configB) {
      return NextResponse.json({ error: 'A selected provider is unavailable or a model is no longer in its /models list. Refresh the selectors and choose available models.' }, { status: 400 });
    }
    const configs = [configA, configB];

    await ensureTable();
    await ensureEvaluationResultsTable();
    const testCases = await sql`
      SELECT id, question, expected_answer
      FROM test_cases
      WHERE id = ${testCaseId} AND user_id = ${userId}
      LIMIT 1
    `;
    const testCase = testCases[0] as { id: number; question: string; expected_answer: string } | undefined;
    if (!testCase) {
      return NextResponse.json({ error: 'Test case not found.' }, { status: 404 });
    }

    const attempts: EvaluationAttempt[] = [];
    for (const modelConfig of configs) {
      attempts.push(await evaluateWithModel(modelConfig, testCase.question, testCase.expected_answer));
    }

    const runId = createEvaluationRunId();
    const rows = buildEvaluationRows(runId, userId, testCaseId, attempts, (provider, model) => storedModelKey(provider as ProviderName, model));
    try {
      await sql.transaction((transactionSql) => rows.map((row) => transactionSql`
        INSERT INTO evaluation_results (
          user_id, test_case_id, model, answer, score, score_reason, latency_ms, error, run_id
        )
        VALUES (
          ${row.user_id}, ${row.test_case_id}, ${row.model}, ${row.answer}, ${row.score},
          ${row.score_reason}, ${row.latency_ms}, ${row.error}, ${row.run_id}
        )
      `));
    } catch {
      return NextResponse.json({ error: 'Evaluation results could not be saved atomically. No partial run was saved; check the database connection and try again.' }, { status: 500 });
    }

    let benchmark;
    try {
      benchmark = await getBenchmark(userId);
    } catch {
      return NextResponse.json({ error: 'Both evaluation results were saved atomically, but benchmark data could not be loaded.' }, { status: 500 });
    }
    return NextResponse.json({
      runId,
      results: attempts.map((attempt) => ({
        testCaseId,
        runId,
        ...attempt,
      })),
      benchmark,
    });
  } catch {
    return NextResponse.json({ error: 'Evaluation could not be completed. Check the provider and database configuration and try again.' }, { status: 500 });
  }
}
