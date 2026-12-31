import { requirePresent, toDecimalString } from '@budget/core';
import { useState } from 'react';
import { useMoveMoney } from '#src/budget/useMoveMoney.ts';
import type { CategoryChoice } from '#src/components/domain/categories/CategoryChoices.tsx';
import { formatMoneyAmount } from '#src/lib/format.ts';
import { parseMoneyInput } from '#src/lib/money-input.ts';
import { notifyUndoable } from '#src/notify/notify.ts';
import { coverSources } from '#src/pages/CoverPage/cover-sources.tsx';
import { buildShortfall } from '#src/pages/CoverPage/shortfall.ts';
import type { CoverFormProperties } from './CoverForm.tsx';

export function useCoverForm({ month, budget, group, line, known, onClose }: CoverFormProperties) {
  const [text, setText] = useState<string | null>(null);
  const [find, setFind] = useState('');
  const move = useMoveMoney(month);
  const need = buildShortfall(line, known);
  const amount = text === null ? need.short : parseMoneyInput(text);
  const isWrong = amount === null || amount <= 0;
  const take = (source: CategoryChoice) => {
    const moved = Math.min(requirePresent(amount), source.available);
    move.mutate({ fromCategoryId: source.id, toCategoryId: line.id, amount: moved });
    notifyUndoable(`Moved ${formatMoneyAmount(moved)} from ${source.name} to ${line.name}`, () => {
      move.mutate({ fromCategoryId: line.id, toCategoryId: source.id, amount: moved });
    });
    setText(null);
    if (moved >= need.short) {
      onClose();
    }
  };
  return {
    need,
    text: text ?? toDecimalString(need.short),
    setText,
    find,
    setFind,
    isWrong,
    sources: coverSources({ budget, group, line, known, taking: isWrong ? 0 : amount, find }),
    take,
  };
}
