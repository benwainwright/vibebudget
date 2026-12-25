import { PotControls } from './PotControls/PotControls.tsx';

import { usePotsPanel } from './usePotsPanel.ts';

import { Alert, Card, Flex, Tag } from 'antd';
import { Muted } from '../Muted/Muted.tsx';

export function PotsPanel() {
  const { status, queryClient, syncing, setSyncing, save } = usePotsPanel();

  const data = status.data;
  if (!data) return status.error ? <Alert type="error" title={status.error.message} /> : null;
  const { settings, plan } = data;
  const potName = (id: string) => data.pots.find((pot) => pot.id === id)?.name ?? 'a deleted pot';

  return (
    <Card data-testid="pots">
      <Flex vertical gap={12}>
        {settings.accountId && (
          <div>
            <Tag color={settings.enabled ? 'green' : 'default'}>{settings.enabled ? 'Moving money' : 'Preview only'}</Tag>
          </div>
        )}
        {settings.accountId === null ? (
          <Muted>Link a Monzo account to keep its pots in step with your budget.</Muted>
        ) : (
          <PotControls
            save={save}
            syncing={syncing}
            setSyncing={setSyncing}
            queryClient={queryClient}
            data={data}
            settings={settings}
            plan={plan}
            potName={potName}
          />
        )}
      </Flex>
    </Card>
  );
}
