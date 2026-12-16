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
  modelConfig: (typeof evaluationModels)[number],
  question: string,
  expectedAnswer: string,
): Promise<EvaluationAttempt> {
  const startedAt = Date.now();
  const apiKey = process.env[modelConfig.keyName];

  if (!apiKey) {
    return {
      provider: modelConfig.provider,
      model: modelConfig.model,
      success: false,
      answer: null,
      score: null,
      scoreReason: null,
      latencyMs: 0,
      error: `${modelConfig.keyName} is missing from the server environment.`,
    };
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
          { role: 'system', content: 'Answer the user question directly and clearly. Do not refer to an expected answer or scoring rubric.' },
          { role: 'user', content: question },
        ],
        temperature: 0.2,
        [modelConfig.maxTokensField]: 1200,
      }),
      signal: AbortSignal.timeout(60_000),
      cache: 'no-store',
    });

    if (!response.ok) {
      const error = response.status === 401 || response.status === 403
        ? 'The provider rejected its API key. Check the provider key in the server environment.'
        : response.status === 429
          ? 'The provider rate limit was reached. Try again shortly.'
          : response.status >= 500
            ? 'The provider is temporarily unavailable. Try again shortly.'
            : `The provider request failed (HTTP ${response.status}).`;
      return {
        provider: modelConfig.provider,
        model: modelConfig.model,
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
      provider: modelConfig.provider,
      model: modelConfig.model,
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
