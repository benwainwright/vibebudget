import { useWebhooks } from '#src/queries/use-queries.ts';
import { useCheckWebhooks } from '#src/queries/useCheckWebhooks.ts';
import type { WebhookStatusLineProperties } from './WebhookStatusLine.tsx';

type UseWebhookStatusLineInput = Readonly<Pick<WebhookStatusLineProperties, 'accountId'>>;

export type WebhookStatus = NonNullable<ReturnType<typeof useWebhooks>['data']>[number];

export function useWebhookStatusLine({ accountId }: UseWebhookStatusLineInput) {
  const statuses = useWebhooks();
  const check = useCheckWebhooks();
  const status = statuses.data?.find((candidate) => candidate.accountId === accountId);
  return { check, status, isLoading: statuses.isPending };
}
