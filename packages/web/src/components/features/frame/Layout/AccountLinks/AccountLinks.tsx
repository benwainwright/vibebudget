import type { Account } from '@budget/core';
import { HiddenLinks } from '#src/components/core/HiddenLinks/HiddenLinks.tsx';
import { AccountLink } from './AccountLink.tsx';
import { useAccountLinks } from './useAccountLinks.ts';

interface AccountLinksProperties {
  readonly shownAccount: string | null;
  readonly close: () => void;
}

export function AccountLinks({ shownAccount, close }: AccountLinksProperties) {
  const { shown, hidden, warm } = useAccountLinks();
  const linkTo = (account: Account) => (
    <li key={account.id}>
      <AccountLink
        account={account}
        isActive={account.id === shownAccount}
        close={close}
        warm={warm}
      />
    </li>
  );
  return (
    <>
      <ul className="plain-list" style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {shown.map((account) => linkTo(account))}
      </ul>
      <HiddenLinks what="accounts" count={hidden.length}>
        {hidden.map((account) => linkTo(account))}
      </HiddenLinks>
    </>
  );
}
