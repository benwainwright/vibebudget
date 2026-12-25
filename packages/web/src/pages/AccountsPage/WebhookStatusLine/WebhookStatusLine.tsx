import { useWebhooks } from '../../../queries/use-queries.ts';
import { useCheckWebhooks } from '../../../queries/useCheckWebhooks.ts';
import { Flex, Tag, Button } from 'antd';
import { Muted } from '../../../components/Muted/Muted.tsx';
import { money } from '../../../lib/format.ts';

const formatTime = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function WebhookStatusLine({ accountId }: { accountId: string }) {
  const statuses = useWebhooks();
  const check = useCheckWebhooks();
  const status = statuses.data?.find((candidate) => candidate.accountId === accountId);
  if (!status) return null;
  const last = status.lastMessage;
  return (
    <Flex vertical align="flex-start" data-testid={`webhook-${accountId}`}>
      {status.error ? (
        <Tag color="red" title={status.error}>
          Live updates failing: {status.error}
        </Tag>
      ) : status.address ? (
        <Muted small>
          Live updates to {new URL(status.address).host}, checked {formatTime(status.checkedAt as string)}
        </Muted>
      ) : (
        <Tag color="orange">Live updates not set up</Tag>
      )}
      <Muted small>
        {last
          ? `Last from the bank ${formatTime(last.at)}: ${last.outcome}${last.amount === null ? '' : `, ${money(last.amount)}`}`
          : 'Nothing from the bank yet'}
      </Muted>
      <Button
        size="small"
        type="link"
        style={{ padding: 0 }}
        loading={check.isPending}
        onClick={() => {
          check.mutate();
        }}
      >
        Check live updates
      </Button>
    </Flex>
  );
}
