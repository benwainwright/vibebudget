import { SettingOutlined } from '@ant-design/icons';
import { Button, Checkbox, Divider, Dropdown } from 'antd';
import { useState } from 'react';
import { useLocation } from 'react-router';
import { client, unwrap } from '../api.ts';
import { queries, useAccounts, useOptimistic, usePotList } from '../queries.ts';
import { Amount, Muted } from '../ui.tsx';
import { SideLink } from './Layout.tsx';

/**
 * The bank's pots, under the accounts in the sidebar. Each can be hidden from
 * the menu beside the heading, and an account that's hidden or closed takes
 * its pots with it.
 */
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
    // The menu only shows once the pots have loaded.
    update: (cache, hiddenPotIds) =>
      cache.setQueryData(queries.potList().queryKey, (data) => ({ ...(data as NonNullable<typeof data>), hiddenPotIds })),
  });

  const accounts = (list.data?.accounts ?? []).filter((account) => shownAccounts.has(account.accountId));
  // Says why rather than leaving the pots out.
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
          // Stays open while you tick pots on and off.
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
          const note = (text: string) => (
            <div style={{ padding: '0 12px' }}>
              <Muted small>{text}</Muted>
            </div>
          );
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
