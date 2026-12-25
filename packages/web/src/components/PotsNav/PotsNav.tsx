import { Divider } from 'antd';
import { AccountPots } from './AccountPots/AccountPots.tsx';
import { NavNote } from './NavNote/NavNote.tsx';
import { PotChoice } from './PotChoice/PotChoice.tsx';
import { usePotsNav } from './usePotsNav.ts';

interface PotsNavProperties {
  readonly onNavigate?: () => void;
}

export function PotsNav({ onNavigate }: PotsNavProperties) {
  const { error, accounts, hidden, pathname, choosing, setChoosing, toggle } = usePotsNav();
  if (!error && accounts.length === 0) return null;
  const allPots = accounts.flatMap((account) => account.pots);
  return (
    <>
      <Divider titlePlacement="start" plain style={{ margin: '12px 0 8px' }}>
        Pots {!error && <PotChoice choosing={choosing} setChoosing={setChoosing} allPots={allPots} hidden={hidden} toggle={toggle} />}
      </Divider>
      {error ? (
        <NavNote>Couldn’t load the pots: {error.message}</NavNote>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }} data-testid="pots-nav">
          {accounts.map((account) => (
            <AccountPots
              key={account.accountId}
              account={account}
              isOnlyAccount={accounts.length === 1}
              hidden={hidden}
              pathname={pathname}
              onNavigate={onNavigate}
            />
          ))}
        </div>
      )}
    </>
  );
}
