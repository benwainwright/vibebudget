import { type Minor, toDecimalString } from '@budget/core';
import { useState } from 'react';
import { useMoveMoney } from '../../../budget/useMoveMoney.ts';
import type { CategoryChoice } from '../../../components/CategoryChoices/CategoryChoices.tsx';
import { money } from '../../../lib/format.ts';
import { parseMoneyInput } from '../../../lib/money-input.ts';
import { notifySuccess } from '../../../notify/notify.ts';
import { movePlaces } from './move-places.ts';
import type { MoveFormProperties } from './MoveForm.tsx';

export function useMoveForm({ month, budget, line, onGiven }: MoveFormProperties) {
  const move = useMoveMoney(month);
  const [text, setText] = useState<string | null>(null);
  const [find, setFind] = useState('');
  const amount = text === null ? line.available : parseMoneyInput(text);
  const isTooMuch = amount !== null && amount > line.available;
  const give = (place: CategoryChoice) => {
    const moved = amount as Minor;
    move.mutate({ fromCategoryId: line.id, toCategoryId: place.id, amount: moved });
    notifySuccess(`Moved ${money(moved)} from ${line.name} to ${place.name}`);
    onGiven();
  };
  return {
    text: text ?? toDecimalString(line.available),
    setText,
    find,
    setFind,
    isTooMuch,
    isWrong: amount === null || amount <= 0 || isTooMuch,
    places: movePlaces({ budget, categoryId: line.id, find }),
    give,
  };
}
