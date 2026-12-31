import { NavHeading } from '#src/components/features/frame/Layout/NavHeading.tsx';
import { AccountPots } from './AccountPots.tsx';
import { NavNote } from './NavNote.tsx';
import { PotChoice } from './PotChoice.tsx';
import { usePotsNav } from './usePotsNav.ts';

interface PotsNavProperties {
  readonly onNavigate?: () => void;
}

export function PotsNav({ onNavigate }: PotsNavProperties) {
  const { hasFailed, accounts, path, ...choice } = usePotsNav();
  if (!hasFailed && accounts.length === 0) {
    return null;
  }
  return (
    <>
      <NavHeading beside={!hasFailed && <PotChoice {...choice} allPots={accounts.flatMap((account) => account.pots)} />}>Pots</NavHeading>
      {hasFailed ? (
        <NavNote>Couldn’t load your pots</NavNote>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }} data-testid="pots-nav">
          {accounts.map((account) => (
            <AccountPots
              key={account.accountId}
              account={account}
              isOnlyAccount={accounts.length === 1}
              hidden={choice.hidden}
              path={path}
              onNavigate={onNavigate}
            />
          ))}
        </div>
      )}
    </>
  );
}
