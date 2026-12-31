import { useState, type KeyboardEvent } from 'react';
import { toDecimalString } from '@budget/core';
import { formatMoneyAmount } from '#src/lib/format.ts';
import { notifyInfo } from '#src/notify/notify.ts';
import { focusInView } from '#src/lib/focus-in-view.ts';
import { evaluateMoneyInput } from '#src/lib/money-input.ts';
import type { Properties } from './MoneyInput.tsx';

type UseMoneyInputInput = Readonly<Pick<Properties, 'label' | 'value' | 'onCommit'>>;

const STEPS = new Map([
  ['Enter', 1],
  ['ArrowDown', 1],
  ['ArrowUp', -1],
]);

function goToOther(from: HTMLInputElement, step: number) {
  const inputs = from.closest('table')?.querySelectorAll<HTMLInputElement>('input[data-money]:enabled') ?? [];
  const all = [...inputs];
  const to = all[all.indexOf(from) + step];
  if (to) {
    focusInView(to);
  } else {
    from.blur();
  }
}

function handleKey(event: KeyboardEvent<HTMLInputElement>, reset: () => void) {
  const step = STEPS.get(event.key);
  if (step !== undefined) {
    event.preventDefault();
    goToOther(event.currentTarget, step);
  } else if (event.key === 'Escape') {
    reset();
  }
}

export function useMoneyInput({ label, value, onCommit }: UseMoneyInputInput) {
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
      notifyInfo(`“${text}” isn’t an amount, so “${label}” is still ${formatMoneyAmount(value)}`);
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
