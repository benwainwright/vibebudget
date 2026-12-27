import type { DashboardLayout } from '@budget/core';
import { HiddenButton } from '#src/components/core/HiddenButton.tsx';

interface HiddenCardsProperties {
  readonly hidden: DashboardLayout['hidden'];
  readonly onChoose: () => void;
}

export function HiddenCards({ hidden, onChoose }: HiddenCardsProperties) {
  return (
    hidden.length > 0 && (
      <div>
        <HiddenButton what="cards" count={hidden.length} onClick={onChoose} />
      </div>
    )
  );
}
