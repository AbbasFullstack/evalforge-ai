import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { ensureAgentRunsTable, ensureEvaluationResultsTable, ensureTable, sql } from '../../../../lib/db';
import { isAllowedProvider, storedModelKey, type ProviderName } from '../../../../lib/provider-catalog';

type StoredEvaluation = {
  model: string;
  score: number | null;
  latency_ms: number;
  error: string | null;
};

export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let testCaseId: number;
  let slotA: { provider: ProviderName; model: string } | null;
  let slotB: { provider: ProviderName; model: string } | null;
  try {
    const body = await request.json();
    testCaseId = Number(body.test_case_id);
    const parseSlot = (value: unknown) => {
      if (!value || typeof value !== 'object') return null;
      const slot = value as { provider?: unknown; model?: unknown };
      if (!isAllowedProvider(slot.provider) || typeof slot.model !== 'string' || !slot.model.trim()) return null;
      return { provider: slot.provider, model: slot.model.trim() };
    };
    slotA = parseSlot(body.slot_a);
    slotB = parseSlot(body.slot_b);
  } catch {
    return NextResponse.json({ error: 'A valid test_case_id and two selected model slots are required.' }, { status: 400 });
  }

  if (!Number.isSafeInteger(testCaseId) || testCaseId < 1) {
    return NextResponse.json({ error: 'A valid test_case_id is required.' }, { status: 400 });
  }
  if (!slotA || !slotB) {
    return NextResponse.json({ error: 'Choose a provider and a model for both slots.' }, { status: 400 });
  }
  if (slotA.provider === slotB.provider) {
    return NextResponse.json({ error: 'Slot A and Slot B must use different providers.' }, { status: 400 });
  }

  try {
    await Promise.all([ensureTable(), ensureEvaluationResultsTable(), ensureAgentRunsTable()]);
    const ownedCases = await sql`
      SELECT id
      FROM test_cases
      WHERE id = ${testCaseId} AND user_id = ${userId}
      LIMIT 1
    `;
    if (ownedCases.length === 0) {
      return NextResponse.json({ error: 'Test case not found.' }, { status: 404 });
    }

    const savedRows = await sql`
      SELECT DISTINCT ON (model) model, score, latency_ms, error
      FROM evaluation_results
      WHERE user_id = ${userId} AND test_case_id = ${testCaseId}
      ORDER BY model, created_at DESC, id DESC
    ` as unknown as StoredEvaluation[];

    const selectedModels = [slotA, slotB];
    const modelResults = selectedModels.map((config) => {
      const row = savedRows.find((saved) => saved.model === storedModelKey(config.provider, config.model));
      const success = row !== undefined && row.score !== null && row.error === null;
      return {
        provider: config.provider,
        model: config.model,
        success,
        score: success ? row.score : null,
        latencyMs: row?.latency_ms ?? null,
        error: success ? null : row?.error ?? 'No saved model result for this run.',
      };
    });

    const bothScored = modelResults.every((result) => result.success && result.score !== null);
    let winner: string | null = null;
    let improvement: string;
    if (bothScored) {
      const [groq, openRouter] = modelResults;
      if (groq.score === openRouter.score) {
        winner = 'Tie';
        improvement = 'Both answers could cover more expected-answer keywords and meet the answer-length threshold.';
      } else if (groq.score! > openRouter.score!) {
        winner = groq.provider;
        improvement = `${openRouter.provider}'s answer should cover more expected-answer keywords and give sufficient detail.`;
      } else {
        winner = openRouter.provider;
        improvement = `${groq.provider}'s answer should cover more expected-answer keywords and give sufficient detail.`;
      }
    } else {
      improvement = 'Resolve the unavailable model request, then rerun both models for a fair comparison.';
    }

    const resultLines = modelResults.map((result) => result.success
      ? `${result.provider}: ${result.score}/100, ${result.latencyMs} ms.`
      : `${result.provider}: error — ${result.error}`);
    const winnerLine = winner === null
      ? 'Winner: none; both models must return a score for a fair comparison.'
      : winner === 'Tie'
        ? 'Winner: tie; both models scored equally.'
        : `Winner: ${winner}.`;
    const summary = `${winnerLine} ${resultLines.join(' ')} Improve: ${improvement}`;

    const runs = await sql`
      INSERT INTO agent_runs (user_id, test_case_id, winner, summary)
      VALUES (${userId}, ${testCaseId}, ${winner}, ${summary})
      RETURNING id, test_case_id, winner, summary, created_at
    `;

    return NextResponse.json({ run: runs[0], results: modelResults }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'The agent report could not be saved.' }, { status: 500 });
  }
}
