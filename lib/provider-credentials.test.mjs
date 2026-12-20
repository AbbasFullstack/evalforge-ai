import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchWithCredentialFallback } from './provider-credentials.mjs';

function response(status) {
  return new Response(null, { status });
}

test('uses the primary credential first and does not fallback after success', async () => {
  const calls = [];
  const result = await fetchWithCredentialFallback(['primary', 'secondary'], async (credential) => {
    calls.push(credential);
    return response(200);
  });
  assert.deepEqual(calls, ['primary']);
  assert.equal(result.response?.status, 200);
  assert.equal(result.usedFallback, false);
  assert.equal(result.missing, false);
});

test('uses the secondary credential after a primary 401, 403, or 429', async (t) => {
  for (const status of [401, 403, 429]) {
    await t.test(`primary HTTP ${status}`, async () => {
      const calls = [];
      const result = await fetchWithCredentialFallback(['primary', 'secondary'], async (credential) => {
        calls.push(credential);
        return response(calls.length === 1 ? status : 200);
      });
      assert.deepEqual(calls, ['primary', 'secondary']);
      assert.equal(result.response?.status, 200);
      assert.equal(result.usedFallback, true);
    });
  }
});

test('does not fallback for other HTTP failures', async () => {
  const calls = [];
  const result = await fetchWithCredentialFallback(['primary', 'secondary'], async (credential) => {
    calls.push(credential);
    return response(500);
  });
  assert.deepEqual(calls, ['primary']);
  assert.equal(result.response?.status, 500);
  assert.equal(result.usedFallback, false);
});

test('uses the second credential when it is the only configured key', async () => {
  const calls = [];
  const result = await fetchWithCredentialFallback([undefined, 'secondary'], async (credential) => {
    calls.push(credential);
    return response(200);
  });
  assert.deepEqual(calls, ['secondary']);
  assert.equal(result.response?.status, 200);
  assert.equal(result.usedFallback, false);
});

test('reports missing when neither credential is configured', async () => {
  let called = false;
  const result = await fetchWithCredentialFallback([undefined, ''], async () => {
    called = true;
    return response(200);
  });
  assert.equal(called, false);
  assert.equal(result.response, null);
  assert.equal(result.missing, true);
});
