export function logEvent({ area, message, details }: { area: string; message: string; details?: Record<string, unknown> }): void {
  console.info(`[${area}] ${message}${details ? ` ${JSON.stringify(details)}` : ''}`);
}

export function maskWebhookUrl(url: string): string {
  return url.replace(/(\/api\/webhooks\/monzo\/)[^/?#]+/, '$1…');
}
