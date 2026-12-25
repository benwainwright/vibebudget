import { useState, type KeyboardEvent } from 'react';
import { toDecimalString } from '@budget/core';
import { evaluateMoneyInput } from '../../lib/money-input.ts';
import type { Properties } from './MoneyInput.tsx';

type UseMoneyInputInput = Readonly<Pick<Properties, 'value' | 'onCommit'>>;

function handleKey(event: KeyboardEvent<HTMLInputElement>, reset: () => void) {
  if (event.key === 'Enter') {
    event.currentTarget.blur();
  } else if (event.key === 'Escape') {
    reset();
  }
}

export function useMoneyInput({ value, onCommit }: UseMoneyInputInput) {
  const [text, setText] = useState(toDecimalString(value));
  const [lastValue, setLastValue] = useState(value);
  const reset = () => {
    setText(toDecimalString(value));
  };
  if (value !== lastValue) {
    setLastValue(value);
    reset();
  }

  const commit = () => {
    if (text === toDecimalString(value)) {
      return;
    }
    const parsed = evaluateMoneyInput(text, value);
    if (parsed === null) {
      reset();
      return;
    }
    setText(toDecimalString(parsed));
    if (parsed !== value) {
      onCommit(parsed);
    }
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    handleKey(event, reset);
  };
  return { text, setText, commit, onKeyDown };
}
