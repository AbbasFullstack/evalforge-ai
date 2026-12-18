export const allowedProviders = ['Groq', 'OpenRouter', 'OrcaRouter', 'Fast Router'] as const;
export type ProviderName = (typeof allowedProviders)[number];
export type DiscoverableProvider = Extract<ProviderName, 'Groq' | 'OpenRouter'>;

export type ProviderModel = { id: string; name: string };
export type ProviderCatalogEntry = {
  provider: ProviderName;
  available: boolean;
  reason: string | null;
  models: ProviderModel[];
};

export type EvaluationModelConfig = {
  provider: DiscoverableProvider;
  model: string;
  endpoint: string;
  keyName: 'GROQ_API_KEY' | 'OPENROUTER_API_KEY';
  maxTokensField: 'max_completion_tokens' | 'max_tokens';
};

const modelListCacheSeconds = 60 * 60 * 24;
// Groq's /models list also includes models intended for audio, speech, or moderation endpoints.
const groqNonChatModelId = /(whisper|distil-whisper|orpheus|prompt[-_]?guard|guard[-_]?\d|safety|safeguard|moderation|playai[-_]?tts|\btts\b|speech|transcription|audio)/i;
const configurations: Record<DiscoverableProvider, Omit<EvaluationModelConfig, 'model'> & { modelsEndpoint: string }> = {
  Groq: {
    provider: 'Groq',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    modelsEndpoint: 'https://api.groq.com/openai/v1/models',
    keyName: 'GROQ_API_KEY',
    maxTokensField: 'max_completion_tokens',
  },
  OpenRouter: {
    provider: 'OpenRouter',
    endpoint: 'https://openrouter.ai/api/v1/chat/completions',
    modelsEndpoint: 'https://openrouter.ai/api/v1/models',
    keyName: 'OPENROUTER_API_KEY',
    maxTokensField: 'max_tokens',
  },
};

function unavailable(provider: ProviderName, reason: string): ProviderCatalogEntry {
  return { provider, available: false, reason, models: [] };
}

async function fetchProviderModels(provider: DiscoverableProvider): Promise<ProviderCatalogEntry> {
  const config = configurations[provider];
  const apiKey = process.env[config.keyName];
  if (!apiKey) {
    return unavailable(provider, `${config.keyName} is not configured on the server.`);
  }

  try {
    const response = await fetch(config.modelsEndpoint, {
      headers: provider === 'Groq' ? { Authorization: `Bearer ${apiKey}` } : undefined,
      next: { revalidate: modelListCacheSeconds },
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      return unavailable(provider, `The ${provider} model list request failed (HTTP ${response.status}).`);
    }

    const payload = await response.json() as { data?: Array<{ id?: unknown; name?: unknown }> };
    const models = (Array.isArray(payload.data) ? payload.data : [])
      .filter((item): item is { id: string; name?: unknown } => typeof item?.id === 'string')
      .filter((item) => provider !== 'Groq' || !groqNonChatModelId.test(item.id))
      .filter((item) => provider !== 'OpenRouter' || item.id.endsWith(':free'))
      .map((item) => ({ id: item.id, name: typeof item.name === 'string' && item.name.trim() ? item.name : item.id }))
      .sort((a, b) => a.id.localeCompare(b.id));

    if (models.length === 0) {
      return unavailable(provider, provider === 'OpenRouter'
        ? 'No :free models were returned by OpenRouter.'
        : 'No models were returned by Groq.');
    }
    return { provider, available: true, reason: null, models };
  } catch {
    return unavailable(provider, `Could not retrieve the ${provider} model list.`);
  }
}

export async function getProviderCatalog(): Promise<ProviderCatalogEntry[]> {
  const [groq, openRouter] = await Promise.all([
    fetchProviderModels('Groq'),
    fetchProviderModels('OpenRouter'),
  ]);
  const noIntegrationReason = 'Unavailable: no existing /models integration or provider key name is configured.';
  return [
    groq,
    openRouter,
    unavailable('OrcaRouter', noIntegrationReason),
    unavailable('Fast Router', noIntegrationReason),
  ];
}

export async function getSelectedModelConfig(provider: ProviderName, model: string): Promise<EvaluationModelConfig | null> {
  if (provider !== 'Groq' && provider !== 'OpenRouter') return null;
  const catalog = await fetchProviderModels(provider);
  if (!catalog.available || !catalog.models.some((entry) => entry.id === model)) return null;
  const config = configurations[provider];
  return {
    provider,
    model,
    endpoint: config.endpoint,
    keyName: config.keyName,
    maxTokensField: config.maxTokensField,
  };
}

export function isAllowedProvider(value: unknown): value is ProviderName {
  return typeof value === 'string' && (allowedProviders as readonly string[]).includes(value);
}

export function storedModelKey(provider: ProviderName, model: string): string {
  return `${provider}::${model}`;
}

export function parseStoredModelKey(value: string): { provider: ProviderName; model: string } {
  const delimiterIndex = value.indexOf('::');
  if (delimiterIndex > 0) {
    const provider = value.slice(0, delimiterIndex);
    if (isAllowedProvider(provider)) {
      return { provider, model: value.slice(delimiterIndex + 2) };
    }
  }

  // Preserve interpretation of historical runs saved before provider-qualified keys.
  return value.startsWith('nvidia/')
    ? { provider: 'OpenRouter', model: value }
    : { provider: 'Groq', model: value };
}
