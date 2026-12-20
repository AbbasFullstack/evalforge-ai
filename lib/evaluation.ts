import { fetchWithCredentialFallback } from './provider-credentials.mjs';

export const evaluationModels = [
  {
    provider: 'Groq',
    model: 'openai/gpt-oss-120b',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    keyName: 'GROQ_API_KEY',
    maxTokensField: 'max_completion_tokens',
  },
  {
    provider: 'OpenRouter',
    model: 'nvidia/nemotron-3-super-120b-a12b',
    endpoint: 'https://openrouter.ai/api/v1/chat/completions',
    keyName: 'OPENROUTER_API_KEY',
    maxTokensField: 'max_tokens',
  },
] as const;

const stopWords = new Set([
  'about', 'above', 'after', 'again', 'against', 'also', 'among', 'and', 'any', 'are',
  'because', 'been', 'before', 'being', 'between', 'both', 'but', 'can', 'could', 'did',
  'does', 'each', 'for', 'from', 'had', 'has', 'have', 'how', 'into', 'its', 'just',
  'more', 'most', 'not', 'only', 'other', 'our', 'out', 'over', 'same', 'should', 'some',
  'such', 'than', 'that', 'the', 'their', 'them', 'then', 'there', 'these', 'they', 'this',
  'those', 'through', 'under', 'very', 'was', 'were', 'what', 'when', 'where', 'which',
  'while', 'with', 'would', 'your',
]);

function tokenize(text: string): string[] {
  return text.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

export function scoreAnswer(answer: string, expectedAnswer: string) {
  const answerWords = tokenize(answer);
  const answerTerms = new Set(answerWords);
  const expectedWords = tokenize(expectedAnswer);
  const usefulExpectedWords = expectedWords.filter((word) => word.length >= 3 && !stopWords.has(word));
  const expectedTerms = [...new Set(usefulExpectedWords.length > 0 ? usefulExpectedWords : expectedWords)];
  const matchedTerms = expectedTerms.filter((word) => answerTerms.has(word)).length;
  const overlap = expectedTerms.length === 0 ? 0 : matchedTerms / expectedTerms.length;
  const minimumWords = Math.max(8, Math.min(40, Math.ceil(expectedTerms.length * 0.5)));
  const lengthRatio = Math.min(1, answerWords.length / minimumWords);
  const score = Math.max(0, Math.min(100, Math.round(overlap * 85 + lengthRatio * 15)));
  const reason = expectedTerms.length === 0
    ? `No scorable expected-answer keywords; ${answerWords.length}/${minimumWords} words for the length check.`
    : `Matched ${matchedTerms}/${expectedTerms.length} expected keywords; ${answerWords.length}/${minimumWords} words for the length check.`;

  return { score, reason };
}

export type EvaluationAttempt = {
  provider: string;
  model: string;
  success: boolean;
  answer: string | null;
  score: number | null;
  scoreReason: string | null;
  latencyMs: number;
  error: string | null;
};

export async function evaluateWithModel(
  modelConfig: (typeof evaluationModels)[number] | import('./provider-catalog').EvaluationModelConfig,
  question: string,
  expectedAnswer: string,
): Promise<EvaluationAttempt> {
  const startedAt = Date.now();
  const config = modelConfig as {
    provider: string;
    model: string;
    endpoint: string;
    keyName: string;
    fallbackKeyName?: string;
    maxTokensField: 'max_completion_tokens' | 'max_tokens';
  };
  const credentialNames = [config.keyName, config.fallbackKeyName].filter((name): name is string => Boolean(name));
  const credentials = credentialNames.map((name) => process.env[name]);

  if (!credentials.some(Boolean)) {
    return {
      provider: config.provider,
      model: config.model,
      success: false,
      answer: null,
      score: null,
      scoreReason: null,
      latencyMs: 0,
      error: `No API key is configured for ${config.provider}. Add ${credentialNames.join(' or ')} to the server environment.`,
    };
  }

  try {
    const requestBody = {
      model: config.model,
      messages: [
        { role: 'system', content: 'Answer the user question directly and clearly. Do not refer to an expected answer or scoring rubric.' },
        { role: 'user', content: question },
      ],
      temperature: 0.2,
      [config.maxTokensField]: 1200,
    };
    const { response, usedFallback, statuses } = await fetchWithCredentialFallback(credentials, (apiKey) => fetch(config.endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(60_000),
      cache: 'no-store',
    }));
    if (!response) throw new Error('Provider credentials were not available.');

    if (!response.ok) {
      let error: string;
      if (usedFallback) {
        const [primaryStatus, fallbackStatus] = statuses;
        if ([401, 403].includes(primaryStatus) && [401, 403].includes(fallbackStatus)) {
          error = `${config.provider} rejected both configured API keys. Check the keys in the server environment.`;
        } else if (primaryStatus === 429 && fallbackStatus === 429) {
          error = `${config.provider} rate-limited both configured API keys. Try again after the provider limit resets.`;
        } else if ([401, 403].includes(primaryStatus) && fallbackStatus === 429) {
          error = `${config.provider} rejected the primary API key and rate-limited the fallback key. Check the primary key or retry later.`;
        } else if (primaryStatus === 429 && [401, 403].includes(fallbackStatus)) {
          error = `${config.provider} rate-limited the primary API key and rejected the fallback key. Check the fallback key or retry later.`;
        } else if ([401, 403].includes(fallbackStatus)) {
          error = `${config.provider} rejected the fallback API key; the primary request returned HTTP ${primaryStatus}. Check the configured keys.`;
        } else if (fallbackStatus === 429) {
          error = `${config.provider} rate-limited the fallback API key; the primary request returned HTTP ${primaryStatus}. Try again shortly.`;
        } else {
          error = `${config.provider} model request failed: primary key HTTP ${primaryStatus}; fallback key HTTP ${fallbackStatus}.`;
        }
      } else if (response.status === 401 || response.status === 403) {
        error = `${config.provider} rejected its configured API key. Check the key in the server environment.`;
      } else if (response.status === 429) {
        error = `${config.provider} rate limit was reached. Try again shortly.`;
      } else if (response.status >= 500) {
        error = `${config.provider} is temporarily unavailable. Try again shortly.`;
      } else {
        error = `${config.provider} request failed (HTTP ${response.status}).`;
      }
      return {
        provider: config.provider,
        model: config.model,
        success: false,
        answer: null,
        score: null,
        scoreReason: null,
        latencyMs: Date.now() - startedAt,
        error,
      };
    }

    const payload = await response.json() as {
      choices?: Array<{ message?: { content?: string | null } }>;
    };
    const answer = payload.choices?.[0]?.message?.content?.trim();
    if (!answer) {
      return {
        provider: modelConfig.provider,
        model: modelConfig.model,
        success: false,
        answer: null,
        score: null,
        scoreReason: null,
        latencyMs: Date.now() - startedAt,
        error: 'The provider returned no answer.',
      };
    }

    const scoring = scoreAnswer(answer, expectedAnswer);
    return {
      provider: config.provider,
      model: config.model,
      success: true,
      answer,
      score: scoring.score,
      scoreReason: scoring.reason,
      latencyMs: Date.now() - startedAt,
      error: null,
    };
  } catch (error) {
    const isTimeout = error instanceof Error && error.name === 'TimeoutError';
    return {
      provider: modelConfig.provider,
      model: modelConfig.model,
      success: false,
      answer: null,
      score: null,
      scoreReason: null,
      latencyMs: Date.now() - startedAt,
      error: isTimeout ? 'The provider request timed out after 60 seconds.' : 'Could not reach the provider. Check the server connection and try again.',
    };
  }
}

export async function generateApiCachingTestCase(): Promise<
  | { success: true; question: string; expectedAnswer: string }
  | { success: false; error: string }
> {
  const modelConfig = evaluationModels[0];
  const apiKey = process.env[modelConfig.keyName];
  if (!apiKey) {
    return { success: false, error: `${modelConfig.keyName} is missing; the agent cannot create a test case.` };
  }

  try {
    const response = await fetch(modelConfig.endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: modelConfig.model,
        messages: [
          {
            role: 'system',
            content: 'Create exactly one original, technically accurate test case about API performance and caching. Return only a JSON object with string fields "question" and "expected_answer". The question must be answerable and specific. The expected_answer must state the key concepts a strong answer should include. Do not add markdown or extra fields.',
          },
          { role: 'user', content: 'Topic: API performance and caching. Create one practical question about how caching affects API latency/throughput, including a relevant trade-off or cache invalidation consideration.' },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.3,
        [modelConfig.maxTokensField]: 1000,
      }),
      signal: AbortSignal.timeout(60_000),
      cache: 'no-store',
    });

    if (!response.ok) {
      const error = response.status === 401 || response.status === 403
        ? 'Groq rejected its API key. Check the server environment.'
        : response.status === 429
          ? 'Groq rate limit was reached. Try again shortly.'
          : response.status >= 500
            ? 'Groq is temporarily unavailable. Try again shortly.'
            : `Test-case generation failed (HTTP ${response.status}).`;
      return { success: false, error };
    }

    const payload = await response.json() as {
      choices?: Array<{ message?: { content?: string | null } }>;
    };
    const content = payload.choices?.[0]?.message?.content;
    if (!content) {
      return { success: false, error: 'Groq returned no generated test case.' };
    }

    const generated = JSON.parse(content) as { question?: unknown; expected_answer?: unknown };
    const question = typeof generated.question === 'string' ? generated.question.trim() : '';
    const expectedAnswer = typeof generated.expected_answer === 'string' ? generated.expected_answer.trim() : '';
    if (question.length < 20 || expectedAnswer.length < 30) {
      return { success: false, error: 'Groq returned an incomplete test case; no case was saved.' };
    }
    if (!/api|cach|latency|throughput/i.test(`${question} ${expectedAnswer}`)) {
      return { success: false, error: 'Groq returned a test case outside the requested API performance and caching topic; no case was saved.' };
    }

    return { success: true, question, expectedAnswer };
  } catch (error) {
    const isTimeout = error instanceof Error && error.name === 'TimeoutError';
    const isJsonError = error instanceof SyntaxError;
    return {
      success: false,
      error: isTimeout
        ? 'Groq test-case generation timed out after 60 seconds.'
        : isJsonError
          ? 'Groq did not return valid JSON; no test case was saved.'
          : 'Could not reach Groq. Check the server connection and try again.',
    };
  }
}
