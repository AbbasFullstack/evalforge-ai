export type CredentialFallbackResult = {
  response: Response | null;
  usedFallback: boolean;
  missing: boolean;
  statuses: number[];
};

export function fetchWithCredentialFallback(
  credentials: Array<string | undefined>,
  request: (credential: string) => Promise<Response>,
): Promise<CredentialFallbackResult>;
