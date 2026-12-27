import { sum } from '@budget/core';
import type { TransfersRowProperties } from './TransfersRow.tsx';

export function useTransfersRow({
  transfers,
  context,
}: Pick<TransfersRowProperties, 'transfers' | 'context'>) {
  const chosen = transfers.filter((transfer) => context.picked.has(transfer.id)).length;
  const isAllChosen = chosen === transfers.length;
  const choose = (isOn: boolean) => {
    for (const transfer of transfers) {
      context.onPick(transfer.id, { isOn });
    }
  };
  return {
    label: `${String(transfers.length)} transfers`,
    chosen,
    isAllChosen,
    choose,
    toggleAll: () => {
      choose(!isAllChosen);
    },
    total: sum(transfers.map((transfer) => transfer.amount)),
  };
}
