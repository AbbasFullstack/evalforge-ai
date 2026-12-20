import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateUseCaseRecommendation, useCaseModes } from './use-case-recommendation.mjs';

const selected = [
  { provider: 'Groq', model: 'model-a' },
  { provider: 'OpenRouter', model: 'model-b' },
];

test('Coding and Reasoning uses 85% score and 15% speed with known values', () => {
  const rows = [
    { provider: 'Groq', model: 'model-a', average_score: 80, average_latency_ms: 1000, scored_runs: 3 },
    { provider: 'OpenRouter', model: 'model-b', average_score: 70, average_latency_ms: 2000, scored_runs: 2 },
  ];
  const result = calculateUseCaseRecommendation(useCaseModes.find((mode) => mode.id === 'coding'), selected, rows);
  assert.equal(result.models[0].speedScore, 100);
  assert.equal(result.models[0].weightedScore, 83);
  assert.equal(result.models[1].speedScore, 50);
  assert.equal(result.models[1].weightedScore, 67);
  assert.equal(result.winner.provider, 'Groq');
  assert.equal(result.isTie, false);
});

test('returns an honest empty result if either selected model has no scored runs', () => {
  const rows = [
    { provider: 'Groq', model: 'model-a', average_score: 80, average_latency_ms: 1000, scored_runs: 1 },
    { provider: 'OpenRouter', model: 'model-b', average_score: null, average_latency_ms: 2000, scored_runs: 0 },
  ];
  assert.equal(calculateUseCaseRecommendation(useCaseModes[0], selected, rows), null);
});

test('reports a tie when weighted scores differ by less than one point', () => {
  const rows = [
    { provider: 'Groq', model: 'model-a', average_score: 80, average_latency_ms: 1000, scored_runs: 1 },
    { provider: 'OpenRouter', model: 'model-b', average_score: 79.5, average_latency_ms: 1000, scored_runs: 1 },
  ];
  const result = calculateUseCaseRecommendation(useCaseModes[0], selected, rows);
  assert.ok(result.difference < 1.0);
  assert.equal(result.isTie, true);
  assert.equal(result.winner, null);
});
