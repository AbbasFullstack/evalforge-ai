import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeProviderModels } from './provider-model-filter.mjs';

test('filters non-chat model types and marks/prioritizes free models', () => {
  const models = normalizeProviderModels([
    { id: 'vendor/paid-chat', name: 'Paid Chat', pricing: { prompt: '0.0001', completion: '0.0002' } },
    { id: 'vendor/chat-zero-price', name: 'Zero Price Chat', pricing: { prompt: '0', completion: '0' } },
    { id: 'vendor/chat:free', name: 'Free ID Chat' },
    { id: 'vendor/embed-v1', name: 'Embedding model' },
    { id: 'vendor/image-gen', name: 'Image generator' },
    { id: 'vendor/audio-transcriber', name: 'Audio transcription' },
    { id: 'vendor/moderation', name: 'Moderation model' },
    { id: 'vendor/reranker', name: 'Rerank model' },
  ]);
  assert.deepEqual(models.map((model) => model.id), ['vendor/chat:free', 'vendor/chat-zero-price', 'vendor/paid-chat']);
  assert.equal(models[0].isFree, true);
  assert.match(models[0].name, /^Free · /);
  assert.equal(models[1].isFree, true);
  assert.equal(models[2].isFree, false);
});

test('caps a provider catalog at 20 models after free-first sorting', () => {
  const models = normalizeProviderModels(Array.from({ length: 25 }, (_, index) => ({
    id: `vendor/model-${String(index).padStart(2, '0')}${index === 24 ? ':free' : ''}`,
    name: `Model ${String(index).padStart(2, '0')}`,
    pricing: index === 23 ? { prompt: '0', completion: '0' } : undefined,
  })));
  assert.equal(models.length, 20);
  assert.equal(models[0].isFree, true);
  assert.equal(models[1].isFree, true);
});
