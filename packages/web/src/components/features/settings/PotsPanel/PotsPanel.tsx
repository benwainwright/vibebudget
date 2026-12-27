import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { hasText } from '@budget/core';
import { PotControls } from './PotControls.tsx';

import { usePotsPanel } from './usePotsPanel.ts';

import { Card, Flex, Tag } from 'antd';
import { Muted } from '#src/components/core/Muted.tsx';

export function PotsPanel() {
  const { status, syncing, sync, save } = usePotsPanel();
  const { data } = status;
  if (!data) {
    return status.error ? <LoadFailed what="your pots" /> : null;
  }
  const { accountId, enabled } = data.settings;
  return (
    <Card data-testid="pots">
      <Flex vertical gap={12}>
        {hasText(accountId) && (
          <div>
            <Tag color={enabled ? 'green' : 'default'}>
              {enabled ? 'Moving money' : 'Preview only'}
            </Tag>
          </div>
        )}
        {accountId === null ? (
          <Muted>Link a Monzo account to keep its pots in step with your budget.</Muted>
        ) : (
          <PotControls save={save} syncing={syncing} sync={sync} data={data} />
        )}
      </Flex>
    </Card>
  );
}
