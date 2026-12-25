import { type Minor, toDecimalString } from '@budget/core';
import { useState } from 'react';
import { useMoveMoney } from '../../../budget/useMoveMoney.ts';
import type { CategoryChoice } from '../../../components/CategoryChoices/CategoryChoices.tsx';
import { money } from '../../../lib/format.ts';
import { parseMoneyInput } from '../../../lib/money-input.ts';
import { notifySuccess } from '../../../notify/notify.ts';
import { coverSources } from '../cover-sources.tsx';
import { shortfall } from '../shortfall.ts';
import type { CoverFormProperties } from './CoverForm.tsx';

export function useCoverForm({ month, budget, group, line, known, onClose }: CoverFormProperties) {
  const [text, setText] = useState<string | null>(null);
  const move = useMoveMoney(month);
  const need = shortfall(line, known);
  const amount = text === null ? need.short : parseMoneyInput(text);
  const isWrong = amount === null || amount <= 0;
  const take = (source: CategoryChoice) => {
    const moved = Math.min(amount as Minor, source.available);
    move.mutate({ fromCategoryId: source.id, toCategoryId: line.id, amount: moved });
    notifySuccess(`Moved ${money(moved)} from ${source.name} to ${line.name}`);
    setText(null);
    if (moved >= need.short) onClose();
  };
  return {
    need,
    text: text ?? toDecimalString(need.short),
    setText,
    isWrong,
    sources: coverSources({ budget, group, line, known, taking: isWrong ? 0 : amount }),
    take,
  };
}
