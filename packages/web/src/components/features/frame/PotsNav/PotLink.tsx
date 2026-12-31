import type { Pot } from '@budget/core';
import { Amount } from '#src/components/domain/money/Amount.tsx';
import { SideLink } from '#src/components/core/SideLink/SideLink.tsx';
import { getPotPath } from '#src/lib/pot-path.ts';

interface PotLinkProperties {
  readonly accountId: string;
  readonly pot: Pot;
  readonly path: string;
  readonly onNavigate: (() => void) | undefined;
}

export function PotLink({ accountId, pot, path, onNavigate }: PotLinkProperties) {
  const to = getPotPath({ accountId, potId: pot.id });
  return <SideLink to={to} active={path === to} onClick={onNavigate} label={pot.name} right={<Amount value={pot.balance} />} />;
}
