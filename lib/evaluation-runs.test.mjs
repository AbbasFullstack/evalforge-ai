import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEvaluationRows,
  createEvaluationRunId,
  selectLatestCompletePair,
} from './evaluation-runs.mjs';

test('normal evaluation creates two rows with the same run ID', () => {
  const runId = createEvaluationRunId();
  const attempts = [
    { provider: 'Groq', model: 'model-a', answer: 'A', score: 82, scoreReason: 'match', latencyMs: 120, error: null },
    { provider: 'OpenRouter', model: 'model-b', answer: 'B', score: 79, scoreReason: 'match', latencyMs: 240, error: null },
  ];
  const rows = buildEvaluationRows(runId, 'user-1', 7, attempts, (provider, model) => `${provider}:${model}`);

  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((row) => row.run_id), [runId, runId]);
  assert.deepEqual(rows.map((row) => row.model), ['Groq:model-a', 'OpenRouter:model-b']);
});

test('latest result selection returns the newest complete pair, never a mixed run', () => {
  const rows = [
    { id: 1, run_id: 'older', model: 'Groq:a', created_at: '2026-12-20T07:00:00Z' },
    { id: 2, run_id: 'older', model: 'OpenRouter:b', created_at: '2026-12-20T07:00:01Z' },
    { id: 3, run_id: 'partial-newer', model: 'Groq:a', created_at: '2026-12-20T07:30:00Z' },
    { id: 4, run_id: 'newest-complete', model: 'Groq:c', created_at: '2026-12-20T07:20:00Z' },
    { id: 5, run_id: 'newest-complete', model: 'OpenRouter:d', created_at: '2026-12-20T07:20:01Z' },
    { id: 6, run_id: null, model: 'OpenRouter:b', created_at: '2026-12-20T07:40:00Z' },
    { id: 7, run_id: 'duplicate-models', model: 'Groq:a', created_at: '2026-12-20T07:35:00Z' },
    { id: 8, run_id: 'duplicate-models', model: 'Groq:a', created_at: '2026-12-20T07:35:01Z' },
  ];

  const pair = selectLatestCompletePair(rows);
  assert.deepEqual(pair.map((row) => row.run_id), ['newest-complete', 'newest-complete']);
  assert.deepEqual(pair.map((row) => row.model).sort(), ['Groq:c', 'OpenRouter:d']);
});
