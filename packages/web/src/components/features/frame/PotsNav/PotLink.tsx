import type { Pot } from '@budget/core';
import { Amount } from '#src/components/domain/money/Amount.tsx';
import { SideLink } from '#src/components/core/SideLink/SideLink.tsx';
import { potPath } from '#src/lib/pot-path.ts';

interface PotLinkProperties {
  readonly accountId: string;
  readonly pot: Pot;
  readonly pathname: string;
  readonly onNavigate: (() => void) | undefined;
}

export function PotLink({ accountId, pot, pathname, onNavigate }: PotLinkProperties) {
  const to = potPath({ accountId, potId: pot.id });
  return (
    <SideLink
      to={to}
      active={pathname === to}
      onClick={onNavigate}
      label={pot.name}
      right={<Amount value={pot.balance} />}
    />
  );
}
