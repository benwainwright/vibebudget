import { potPath } from '#src/lib/pot-path.ts';
import { hasText } from '@budget/core';
import { Amount } from '#src/components/Amount.tsx';
import { SideLink } from '#src/components/SideLink/SideLink.tsx';
import { NavNote } from './NavNote.tsx';
import type { usePotsNav } from './usePotsNav.ts';

interface AccountPotsProperties extends Pick<ReturnType<typeof usePotsNav>, 'hidden' | 'pathname'> {
  readonly account: ReturnType<typeof usePotsNav>['accounts'][number];
  readonly isOnlyAccount: boolean;
  readonly onNavigate: (() => void) | undefined;
}

export function AccountPots({ account, isOnlyAccount, hidden, pathname, onNavigate }: Readonly<AccountPotsProperties>) {
  const { accountId, accountName, error, pots } = account;
  const shown = pots.map((pot) => ({ ...pot, to: potPath({ accountId, potId: pot.id }) })).filter((pot) => !hidden.has(pot.id));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {!isOnlyAccount && <NavNote>{accountName}</NavNote>}
      {hasText(error) && <NavNote>Couldn’t read the pots: {error}</NavNote>}
      {shown.map(({ id, to, name, balance }) => (
        <SideLink key={id} to={to} active={pathname === to} onClick={onNavigate} label={name} right={<Amount value={balance} />} />
      ))}
      {!hasText(error) && shown.length === 0 && <NavNote>{pots.length === 0 ? 'No pots.' : 'All pots hidden.'}</NavNote>}
    </div>
  );
}
