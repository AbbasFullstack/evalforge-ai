const retryableCredentialStatuses = new Set([401, 403, 429]);

/**
 * Try configured credentials in order. A later credential is tried only when
 * the previous HTTP response is an authentication or rate-limit rejection.
 * Network errors and other HTTP statuses are returned/thrown without retry.
 */
export async function fetchWithCredentialFallback(credentials, request) {
  const configured = credentials.filter((credential) => typeof credential === 'string' && credential.length > 0);
  if (configured.length === 0) {
    return { response: null, usedFallback: false, missing: true, statuses: [] };
  }

  let response = await request(configured[0]);
  const statuses = [response.status];
  if (configured.length > 1 && retryableCredentialStatuses.has(response.status)) {
    response = await request(configured[1]);
    statuses.push(response.status);
    return { response, usedFallback: true, missing: false, statuses };
  }
  return { response, usedFallback: false, missing: false, statuses };
}
