import { pino } from 'pino';

export const log = pino({ level: process.env['LOG_LEVEL'] ?? 'info' });

interface LoggedEvent {
  area: string;
  message: string;
  details?: Record<string, unknown>;
}

export function logEvent({ area, message, details }: LoggedEvent): void {
  log.info({ area, ...details }, message);
}

export function maskWebhookUrl(url: string): string {
  return url.replace(/(\/api\/webhooks\/monzo\/)[^/?#]+/, '$1…');
}
