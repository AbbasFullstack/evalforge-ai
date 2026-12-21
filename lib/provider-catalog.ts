import { fetchWithCredentialFallback } from './provider-credentials.mjs';
import { normalizeProviderModels } from './provider-model-filter.mjs';

export const allowedProviders = ['Groq', 'OpenRouter', 'Cloudflare Workers AI', 'Fast Router'] as const;
export type ProviderName = (typeof allowedProviders)[number];
export type DiscoverableProvider = ProviderName;
export type ProviderModel = { id: string; name: string; isFree: boolean };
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
  keyName: string;
  fallbackKeyName?: string;
  maxTokensField: 'max_completion_tokens' | 'max_tokens';
};

type ProviderConfig = Omit<EvaluationModelConfig, 'model'> & {
  modelsEndpoint: string;
  keyNames: [string, string?];
  discoveryUsesBearer: boolean;
};

const modelListCacheSeconds = 60 * 60 * 24;
const configurations: Record<DiscoverableProvider, ProviderConfig> = {
  Groq: {
    provider: 'Groq',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    modelsEndpoint: 'https://api.groq.com/openai/v1/models',
    keyName: 'GROQ_API_KEY',
    keyNames: ['GROQ_API_KEY'],
    discoveryUsesBearer: true,
    maxTokensField: 'max_completion_tokens',
  },
  OpenRouter: {
    provider: 'OpenRouter',
    endpoint: 'https://openrouter.ai/api/v1/chat/completions',
    modelsEndpoint: 'https://openrouter.ai/api/v1/models',
    keyName: 'OPENROUTER_API_KEY',
    keyNames: ['OPENROUTER_API_KEY'],
    discoveryUsesBearer: false,
    maxTokensField: 'max_tokens',
  },
  'Cloudflare Workers AI': {
    provider: 'Cloudflare Workers AI',
    endpoint: `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/ai/v1/chat/completions`,
    modelsEndpoint: `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/ai/v1/models`,
    keyName: 'CLOUDFLARE_API_TOKEN',
    keyNames: ['CLOUDFLARE_API_TOKEN'],
    discoveryUsesBearer: true,
    maxTokensField: 'max_tokens',
  },
  'Fast Router': {
    provider: 'Fast Router',
    endpoint: 'https://api.fastrouter.ai/api/v1/chat/completions',
    modelsEndpoint: 'https://api.fastrouter.ai/api/v1/models',
    keyName: 'FASTROUTER_API_KEY',
    fallbackKeyName: 'FASTROUTER_API_KEY_2',
    keyNames: ['FASTROUTER_API_KEY', 'FASTROUTER_API_KEY_2'],
    discoveryUsesBearer: true,
    maxTokensField: 'max_tokens',
  },
};

function unavailable(provider: ProviderName, reason: string): ProviderCatalogEntry {
  return { provider, available: false, reason, models: [] };
}

function configuredKeys(config: ProviderConfig): Array<string | undefined> {
  return config.keyNames.filter((name): name is string => Boolean(name)).map((name) => process.env[name]);
}

function discoveryFailureReason(provider: ProviderName, statuses: number[], usedFallback: boolean): string {
  const status = statuses[statuses.length - 1];
  if (usedFallback) {
    const [primaryStatus, fallbackStatus] = statuses;
    if ([401, 403].includes(primaryStatus) && [401, 403].includes(fallbackStatus)) {
      return `${provider} rejected both configured API keys (HTTP ${primaryStatus}, then HTTP ${fallbackStatus}). Check the keys in the server environment.`;
    }
    if (primaryStatus === 429 && fallbackStatus === 429) {
      return `${provider} rate-limited both configured API keys (HTTP 429). Try again after the provider limit resets.`;
    }
    if ([401, 403].includes(primaryStatus) && fallbackStatus === 429) {
      return `${provider} rejected the primary API key and rate-limited the fallback key. Check the primary key or retry after the limit resets.`;
    }
    if (primaryStatus === 429 && [401, 403].includes(fallbackStatus)) {
      return `${provider} rate-limited the primary API key and rejected the fallback key. Check the fallback key or retry after the limit resets.`;
    }
    if ([401, 403].includes(fallbackStatus)) {
      return `${provider} rejected the fallback API key (HTTP ${fallbackStatus}); the primary request returned HTTP ${primaryStatus}. Check the configured keys.`;
    }
    if (fallbackStatus === 429) {
      return `${provider} rate-limited the fallback API key (HTTP 429); the primary request returned HTTP ${primaryStatus}. Try again after the limit resets.`;
    }
    return `${provider} model discovery failed: primary key request HTTP ${primaryStatus}; fallback key request HTTP ${fallbackStatus}.`;
  }
  if (status === 401 || status === 403) {
    return `${provider} rejected the configured API key (HTTP ${status}). Check the key in the server environment.`;
  }
  if (status === 429) return `${provider} rate-limited model discovery (HTTP 429). Try again shortly.`;
  return `The ${provider} model list request failed (HTTP ${status}).`;
}

async function fetchProviderModels(provider: DiscoverableProvider): Promise<ProviderCatalogEntry> {
  const config = configurations[provider];
  const credentials = configuredKeys(config);
  if (!credentials.some(Boolean)) {
    return unavailable(provider, `No API key is configured. Add ${config.keyNames.join(' or ')} to the server environment.`);
  }

  if (provider === 'Cloudflare Workers AI') {
    if (!process.env.CLOUDFLARE_ACCOUNT_ID) {
      return unavailable(provider, 'No account ID is configured. Add CLOUDFLARE_ACCOUNT_ID to the server environment.');
    }
    return { provider, available: true, reason: null, models: [
      { id: '@cf/meta/llama-3.1-8b-instruct', name: 'Llama 3.1 8B Instruct', isFree: true },
      { id: '@cf/meta/llama-3.3-70b-instruct-fp8-fast', name: 'Llama 3.3 70B Instruct', isFree: true },
      { id: '@cf/qwen/qwen2.5-coder-32b-instruct', name: 'Qwen2.5 Coder 32B', isFree: true },
    ] };
  }

  try {
    const result = await fetchWithCredentialFallback(credentials, (apiKey) => fetch(config.modelsEndpoint, {
      headers: config.discoveryUsesBearer ? { Authorization: `Bearer ${apiKey}` } : undefined,
      next: { revalidate: modelListCacheSeconds },
      signal: AbortSignal.timeout(15_000),
    }));
    const response = result.response;
    if (!response) {
      return unavailable(provider, `No API key is configured. Add ${config.keyNames.join(' or ')} to the server environment.`);
    }
    if (!response.ok) return unavailable(provider, discoveryFailureReason(provider, result.statuses, result.usedFallback));

    const payload = await response.json() as { data?: Array<import('./provider-model-filter.mjs').ListedProviderModel> };
    const models = normalizeProviderModels(Array.isArray(payload.data) ? payload.data : []);
    if (models.length === 0) {
      return unavailable(provider, `No chat-compatible models were returned by ${provider}.`);
    }
    return { provider, available: true, reason: null, models };
  } catch {
    return unavailable(provider, `Could not retrieve the ${provider} model list. Check the server connection and try again.`);
  }
}

export async function getProviderCatalog(): Promise<ProviderCatalogEntry[]> {
  return Promise.all(allowedProviders.map((provider) => fetchProviderModels(provider)));
}

export async function getSelectedModelConfig(provider: ProviderName, model: string): Promise<EvaluationModelConfig | null> {
  const catalog = await fetchProviderModels(provider);
  if (!catalog.available || !catalog.models.some((entry) => entry.id === model)) return null;
  const config = configurations[provider];
  return {
    provider,
    model,
    endpoint: config.endpoint,
    keyName: config.keyName,
    fallbackKeyName: config.fallbackKeyName,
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
