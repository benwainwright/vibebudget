import { ENTER_AMOUNT } from '#src/lib/problem-texts.ts';
import { requirePresent, toDecimalString, type Minor } from '@budget/core';
import { useState } from 'react';
import { useMoveMoney } from '#src/budget/useMoveMoney.ts';
import type { CategoryChoice } from '#src/components/domain/categories/CategoryChoices.tsx';
import { formatMoneyAmount } from '#src/lib/format.ts';
import { parseMoneyInput } from '#src/lib/money-input.ts';
import { notifyUndoable } from '#src/notify/notify.ts';
import { movePlaces } from './move-places.ts';
import type { MoveFormProperties } from './MoveForm.tsx';

function findAmountProblem(amount: Minor | null, { name, available }: MoveFormProperties['line']) {
  if (amount === null || amount <= 0) {
    return ENTER_AMOUNT;
  }
  return amount > available ? `${name} only has ${formatMoneyAmount(available)} to move` : undefined;
}

export function useMoveForm({ month, budget, line, onGiven }: MoveFormProperties) {
  const move = useMoveMoney(month);
  const [text, setText] = useState<string | null>(null);
  const [find, setFind] = useState('');
  const amount = text === null ? line.available : parseMoneyInput(text);
  const give = (place: CategoryChoice) => {
    const moved = requirePresent(amount);
    move.mutate({ fromCategoryId: line.id, toCategoryId: place.id, amount: moved });
    notifyUndoable(`Moved ${formatMoneyAmount(moved)} from ${line.name} to ${place.name}`, () => {
      move.mutate({ fromCategoryId: place.id, toCategoryId: line.id, amount: moved });
    });
    onGiven();
  };
  return {
    text: text ?? toDecimalString(line.available),
    setText,
    find,
    setFind,
    problem: findAmountProblem(amount, line),
    places: movePlaces({ budget, categoryId: line.id, find }),
    give,
  };
}
