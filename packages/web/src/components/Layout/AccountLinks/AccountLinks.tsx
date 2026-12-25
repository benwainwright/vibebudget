import { Amount } from '#src/components/Amount.tsx';
import { SideLink } from '#src/components/SideLink/SideLink.tsx';
import { useAccountLinks } from './useAccountLinks.ts';

interface AccountLinksProperties {
  readonly shownAccount: string | null;
  readonly close: () => void;
}

export function AccountLinks({ shownAccount, close }: AccountLinksProperties) {
  const { accounts, warm } = useAccountLinks();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {accounts.map((account) => (
        <SideLink
          key={account.id}
          to={`/transactions?accountId=${account.id}`}
          active={account.id === shownAccount}
          label={account.name}
          onClick={close}
          onMouseEnter={() => {
            warm(account.id);
          }}
          right={<Amount value={account.balance} currency={account.currency} />}
        />
      ))}
    </div>
  );
}
