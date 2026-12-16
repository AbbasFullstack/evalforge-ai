import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { ensureEvaluationResultsTable, ensureTable, sql } from '../../../lib/db';
import { evaluateWithModel, evaluationModels, type EvaluationAttempt } from '../../../lib/evaluation';

type EvaluationResultRow = {
  test_case_id: number;
  model: string;
  answer: string | null;
  score: number | null;
  score_reason: string | null;
  latency_ms: number;
  error: string | null;
};

function getProvider(model: string) {
  return model.startsWith('nvidia/') ? 'OpenRouter' : 'Groq';
}

function formatAttempt(row: {
  test_case_id: number;
  model: string;
  answer: string | null;
  score: number | null;
  score_reason: string | null;
  latency_ms: number;
  error: string | null;
}) {
  return {
    testCaseId: row.test_case_id,
    provider: getProvider(row.model),
    model: row.model,
    success: row.score !== null && row.error === null,
    answer: row.answer,
    score: row.score,
    scoreReason: row.score_reason,
    latencyMs: row.latency_ms,
    error: row.error,
  };
}

async function getBenchmark(userId: string) {
  return sql`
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
        SELECT DISTINCT ON (test_case_id, model)
          test_case_id, model, answer, score, score_reason, latency_ms, error
        FROM evaluation_results
        WHERE user_id = ${userId}
        ORDER BY test_case_id, model, created_at DESC, id DESC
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
  try {
    const body = await request.json();
    testCaseId = Number(body.test_case_id);
  } catch {
    return NextResponse.json({ error: 'A valid test_case_id is required.' }, { status: 400 });
  }

  if (!Number.isSafeInteger(testCaseId) || testCaseId < 1) {
    return NextResponse.json({ error: 'A valid test_case_id is required.' }, { status: 400 });
  }

  try {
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

    const attempts: EvaluationAttempt[] = await Promise.all(
      evaluationModels.map((modelConfig) =>
        evaluateWithModel(modelConfig, testCase.question, testCase.expected_answer),
      ),
    );

    for (const attempt of attempts) {
      await sql`
        INSERT INTO evaluation_results (
          user_id, test_case_id, model, answer, score, score_reason, latency_ms, error
        )
        VALUES (
          ${userId}, ${testCaseId}, ${attempt.model}, ${attempt.answer},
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
