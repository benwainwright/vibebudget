/**
 * Writes one line to the server log (Vercel's Logs tab), tagged with what it's
 * about, such as "webhook", so it's easy to search for. Details go on the
 * same line as JSON. Secrets must be left out by the caller.
 */
export function logEvent(area: string, message: string, details?: Record<string, unknown>): void {
  console.info(`[${area}] ${message}${details ? ` ${JSON.stringify(details)}` : ''}`);
}

/** A webhook address with its secret part hidden, safe to log or show. */
export function maskWebhookUrl(url: string): string {
  return url.replace(/(\/api\/webhooks\/monzo\/)[^/?#]+/, '$1…');
}
