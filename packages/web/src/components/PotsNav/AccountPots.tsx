import type { Pot } from '@budget/core';
import { hasText } from '@budget/core';
import { HiddenLinks } from '#src/components/HiddenLinks/HiddenLinks.tsx';
import { NavNote } from './NavNote.tsx';
import { PotLink } from './PotLink.tsx';
import type { usePotsNav } from './usePotsNav.ts';

interface AccountPotsProperties extends Pick<ReturnType<typeof usePotsNav>, 'hidden' | 'pathname'> {
  readonly account: ReturnType<typeof usePotsNav>['accounts'][number];
  readonly isOnlyAccount: boolean;
  readonly onNavigate: (() => void) | undefined;
}

export function AccountPots({ account, isOnlyAccount, hidden, pathname, onNavigate }: Readonly<AccountPotsProperties>) {
  const { accountId, accountName, error, pots } = account;
  const shown = pots.filter((pot) => !hidden.has(pot.id));
  const rest = pots.filter((pot) => hidden.has(pot.id));
  const linkTo = (pot: Pot) => <PotLink key={pot.id} accountId={accountId} pot={pot} pathname={pathname} onNavigate={onNavigate} />;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {!isOnlyAccount && <NavNote>{accountName}</NavNote>}
      {hasText(error) && <NavNote>Couldn’t read the pots: {error}</NavNote>}
      {shown.map((pot) => linkTo(pot))}
      {!hasText(error) && pots.length === 0 && <NavNote>No pots.</NavNote>}
      <HiddenLinks what="pots" count={rest.length}>
        {rest.map((pot) => linkTo(pot))}
      </HiddenLinks>
    </div>
  );
}
