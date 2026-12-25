import { Muted } from '../Muted/Muted.tsx';
import { usePotList, useAccounts } from '../../queries/use-queries.ts';
import { useLocation } from 'react-router';
import { useState } from 'react';
import { useOptimistic } from '../../queries/useOptimistic.ts';
import { unwrap } from '../../api/unwrap.ts';
import { client } from '../../api/client.ts';
import { queries } from '../../queries/queries.ts';
import { Divider, Dropdown, Checkbox, Button } from 'antd';
import { SettingOutlined } from '@ant-design/icons';
import { SideLink } from '../SideLink/SideLink.tsx';
import { Amount } from '../Amount/Amount.tsx';

const note = (text: string) => (
  <div style={{ padding: '0 12px' }}>
    <Muted small>{text}</Muted>
  </div>
);

export function PotsNav({ onNavigate }: { onNavigate?: () => void }) {
  const list = usePotList();
  const shownAccounts = new Set(
    useAccounts()
      .data?.filter((account) => !account.closed && !account.hidden)
      .map((account) => account.id),
  );
  const location = useLocation();
  const [choosing, setChoosing] = useState(false);
  const save = useOptimistic({
    mutationFn: (hiddenPotIds: string[]) => unwrap(client.pots.settings.$patch({ json: { hiddenPotIds } })),
    scope: 'pot-settings',
    affects: [['pots']],
    update: (cache, hiddenPotIds) =>
      cache.setQueryData(queries.potList().queryKey, (data) => ({ ...(data as NonNullable<typeof data>), hiddenPotIds })),
  });

  const accounts = (list.data?.accounts ?? []).filter((account) => shownAccounts.has(account.accountId));
  if (list.error) {
    return (
      <>
        <Divider titlePlacement="start" plain style={{ margin: '12px 0 8px' }}>
          Pots
        </Divider>
        <div style={{ padding: '0 12px' }}>
          <Muted small>Couldn’t load the pots: {list.error.message}</Muted>
        </div>
      </>
    );
  }
  if (accounts.length === 0) return null;
  const hidden = new Set(list.data?.hiddenPotIds);
  const allPots = accounts.flatMap((account) => account.pots);
  const toggle = (potId: string) => {
    save.mutate(hidden.has(potId) ? [...hidden].filter((id) => id !== potId) : [...hidden, potId]);
  };

  return (
    <>
      <Divider titlePlacement="start" plain style={{ margin: '12px 0 8px' }}>
        Pots{' '}
        <Dropdown
          trigger={['click']}
          open={choosing}
          onOpenChange={(open, info) => {
            if (info.source === 'trigger') setChoosing(open);
          }}
          menu={{
            items: [
              { type: 'group', label: 'Show in the sidebar' },
              ...allPots.map((pot) => ({
                key: pot.id,
                label: (
                  <Checkbox checked={!hidden.has(pot.id)} tabIndex={-1}>
                    {pot.name}
                  </Checkbox>
                ),
              })),
            ],
            onClick: ({ key, domEvent }) => {
              domEvent.preventDefault();
              toggle(key);
            },
          }}
        >
          <Button type="text" size="small" icon={<SettingOutlined aria-hidden />} aria-label="Choose which pots show" />
        </Dropdown>
      </Divider>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }} data-testid="pots-nav">
        {accounts.map((account) => {
          const shown = account.pots.filter((pot) => !hidden.has(pot.id));
          return (
            <div key={account.accountId} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {accounts.length > 1 && note(account.accountName)}
              {account.error && note(`Couldn’t read the pots: ${account.error}`)}
              {shown.map((pot) => {
                const to = `/pots/${account.accountId}/${pot.id}`;
                return (
                  <SideLink
                    key={pot.id}
                    to={to}
                    active={location.pathname === to}
                    onClick={onNavigate}
                    label={pot.name}
                    right={<Amount value={pot.balance} />}
                  />
                );
              })}
              {!account.error && shown.length === 0 && note(account.pots.length === 0 ? 'No pots.' : 'All pots hidden.')}
            </div>
          );
        })}
      </div>
    </>
  );
}
