import { NavHeading } from '#src/components/features/frame/Layout/NavHeading.tsx';
import { AccountPots } from './AccountPots.tsx';
import { NavNote } from './NavNote.tsx';
import { PotChoice } from './PotChoice.tsx';
import { usePotsNav } from './usePotsNav.ts';

interface PotsNavProperties {
  readonly onNavigate?: () => void;
}

export function PotsNav({ onNavigate }: PotsNavProperties) {
  const { error, accounts, pathname, ...choice } = usePotsNav();
  if (!error && accounts.length === 0) {
    return null;
  }
  return (
    <>
      <NavHeading
        beside={
          !error && <PotChoice {...choice} allPots={accounts.flatMap((account) => account.pots)} />
        }
      >
        Pots
      </NavHeading>
      {error ? (
        <NavNote>Couldn’t load your pots</NavNote>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }} data-testid="pots-nav">
          {accounts.map((account) => (
            <AccountPots
              key={account.accountId}
              account={account}
              isOnlyAccount={accounts.length === 1}
              hidden={choice.hidden}
              pathname={pathname}
              onNavigate={onNavigate}
            />
          ))}
        </div>
      )}
    </>
  );
}
