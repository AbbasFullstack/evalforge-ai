import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { ensureEvaluationResultsTable, ensureTable, sql } from '../../../lib/db';
import { evaluateWithModel, type EvaluationAttempt } from '../../../lib/evaluation';
import { getSelectedModelConfig, isAllowedProvider, parseStoredModelKey, storedModelKey, type ProviderName } from '../../../lib/provider-catalog';

type EvaluationResultRow = {
  test_case_id: number;
  model: string;
  answer: string | null;
  score: number | null;
  score_reason: string | null;
  latency_ms: number;
  error: string | null;
};

function formatAttempt(row: {
  test_case_id: number;
  model: string;
  answer: string | null;
  score: number | null;
  score_reason: string | null;
  latency_ms: number;
  error: string | null;
}) {
  const parsed = parseStoredModelKey(row.model);
  return {
    testCaseId: row.test_case_id,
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
      ROUND(AVG(NULLIF(latency_ms, 0)))::integer AS average_latency_ms,
      COUNT(score)::integer AS scored_runs,
      COUNT(*)::integer AS total_runs
    FROM evaluation_results
    WHERE user_id = ${userId}
    GROUP BY model
    ORDER BY model
  `;
  return (rows as unknown as Array<{ model: string; average_score: number | null; average_latency_ms: number | null; scored_runs: number; total_runs: number }>).map((row) => {
    const parsed = parseStoredModelKey(row.model);
    return { ...row, provider: parsed.provider, model: parsed.model, modelKey: storedModelKey(parsed.provider, parsed.model) };
  });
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
    const [benchmark, latestRows] = await Promise.all([
      getBenchmark(userId),
      sql`
        WITH ranked_attempts AS (
          SELECT
            test_case_id, model, answer, score, score_reason, latency_ms, error,
            ROW_NUMBER() OVER (
              PARTITION BY test_case_id
              ORDER BY created_at DESC, id DESC
            ) AS attempt_rank
          FROM evaluation_results
          WHERE user_id = ${userId}
        )
        SELECT test_case_id, model, answer, score, score_reason, latency_ms, error
        FROM ranked_attempts
        WHERE attempt_rank <= 2
        ORDER BY test_case_id, attempt_rank DESC
      `,
    ]);

    return NextResponse.json({
      benchmark,
      latestResults: (latestRows as unknown as EvaluationResultRow[]).map(formatAttempt),
    });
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

    for (const attempt of attempts) {
      await sql`
        INSERT INTO evaluation_results (
          user_id, test_case_id, model, answer, score, score_reason, latency_ms, error
        )
        VALUES (
          ${userId}, ${testCaseId}, ${storedModelKey(attempt.provider as ProviderName, attempt.model)}, ${attempt.answer},
          ${attempt.score}, ${attempt.scoreReason}, ${attempt.latencyMs}, ${attempt.error}
        )
      `;
    }

    const benchmark = await getBenchmark(userId);
    return NextResponse.json({
      results: attempts.map((attempt) => ({
        testCaseId,
        ...attempt,
      })),
      benchmark,
    });
  } catch {
    return NextResponse.json({ error: 'Evaluation results could not be saved. Check the database connection and try again.' }, { status: 500 });
  }
}
