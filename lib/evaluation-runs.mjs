import { randomUUID } from 'node:crypto';

export function createEvaluationRunId() {
  return randomUUID();
}

export function buildEvaluationRows(runId, userId, testCaseId, attempts, storedModelKey) {
  return attempts.map((attempt) => ({
    run_id: runId,
    user_id: userId,
    test_case_id: testCaseId,
    model: storedModelKey(attempt.provider, attempt.model),
    answer: attempt.answer,
    score: attempt.score,
    score_reason: attempt.scoreReason,
    latency_ms: attempt.latencyMs,
    error: attempt.error,
  }));
}

export function selectLatestCompletePair(rows) {
  const byRun = new Map();
  for (const row of rows) {
    if (typeof row.run_id !== 'string' || row.run_id.length === 0) continue;
    const group = byRun.get(row.run_id) || [];
    group.push(row);
    byRun.set(row.run_id, group);
  }

  const completeRuns = [...byRun.values()]
    .filter((group) => group.length === 2 && new Set(group.map((row) => row.model)).size === 2)
    .sort((left, right) => {
      const leftLatest = left.reduce((latest, row) => {
        const time = new Date(row.created_at).getTime();
        return time > latest ? time : latest;
      }, Number.NEGATIVE_INFINITY);
      const rightLatest = right.reduce((latest, row) => {
        const time = new Date(row.created_at).getTime();
        return time > latest ? time : latest;
      }, Number.NEGATIVE_INFINITY);
      if (leftLatest !== rightLatest) return rightLatest - leftLatest;
      return Math.max(...right.map((row) => Number(row.id))) - Math.max(...left.map((row) => Number(row.id)));
    });

  return completeRuns[0] || [];
}
