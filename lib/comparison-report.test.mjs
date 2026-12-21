import test from 'node:test';
import assert from 'node:assert/strict';
import { getWinnerReason } from './comparison-report.mjs';

function results(scoreA, scoreB, successA = true, successB = true) {
  return [
    { provider: 'Provider A', model: 'model-a', success: successA, score: scoreA, latencyMs: 1000 },
    { provider: 'Provider B', model: 'model-b', success: successB, score: scoreB, latencyMs: 1500 },
  ];
}

test('shows Close Call for score gaps of 0, 1, and 2 points', () => {
  for (const [scoreA, scoreB, gap] of [[82, 82, 0], [82, 81, 1], [82, 80, 2]]) {
    const comparison = getWinnerReason(results(scoreA, scoreB));
    assert.equal(comparison.isCloseCall, true, `gap ${gap}`);
    assert.equal(comparison.closeCallFlag, `Close Call — only ${gap} point${gap === 1 ? '' : 's'} apart`);
    assert.match(comparison.reason, /run more test cases before deciding/i);
  }
});

test('does not show Close Call for a score gap of 3 points', () => {
  const comparison = getWinnerReason(results(82, 79));
  assert.equal(comparison.isCloseCall, false);
  assert.equal(comparison.closeCallFlag, null);
  assert.match(comparison.reason, /won by 3 points/);
  assert.doesNotMatch(comparison.reason, /Close Call/i);
});

test('does not show Close Call if either model failed', () => {
  assert.equal(getWinnerReason(results(82, 80, false, true)), null);
  assert.equal(getWinnerReason(results(82, 80, true, false)), null);
  assert.equal(getWinnerReason([...results(82, 80), { provider: 'Provider C', success: false, score: null, latencyMs: 0 }]), null);
});

test('does not show Close Call when either score is not numeric', () => {
  assert.equal(getWinnerReason(results(null, 80)), null);
  assert.equal(getWinnerReason(results(Number.NaN, 80)), null);
});
