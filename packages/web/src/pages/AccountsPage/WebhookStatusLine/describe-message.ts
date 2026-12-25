import { money } from '../../../lib/format.ts';
import { formatTime } from './format-time.ts';
import type { WebhookStatus } from './useWebhookStatusLine.ts';

export function describeMessage(message: WebhookStatus['lastMessage']): string {
  if (!message) {
    return 'Nothing from the bank yet';
  }
  const heard = `Last from the bank ${formatTime(message.at)}: ${message.outcome}`;
  return message.amount === null ? heard : `${heard}, ${money(message.amount)}`;
}
