export type EvaluationAttemptForRun = {
  provider: string;
  model: string;
  answer: string | null;
  score: number | null;
  scoreReason: string | null;
  latencyMs: number;
  error: string | null;
};

export type EvaluationRunRow = {
  run_id: string;
  user_id: string;
  test_case_id: number;
  model: string;
  answer: string | null;
  score: number | null;
  score_reason: string | null;
  latency_ms: number;
  error: string | null;
};

export function createEvaluationRunId(): string;
export function buildEvaluationRows(
  runId: string,
  userId: string,
  testCaseId: number,
  attempts: EvaluationAttemptForRun[],
  storedModelKey: (provider: string, model: string) => string,
): EvaluationRunRow[];
export function selectLatestCompletePair<T extends {
  run_id: string | null;
  model: string;
  created_at: string | Date;
  id: number;
}>(rows: T[]): T[];
