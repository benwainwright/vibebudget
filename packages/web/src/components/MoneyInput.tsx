import { toDecimalString, type Minor } from '@budget/core';
import { Input } from 'antd';
import { useState } from 'react';
import { evaluateMoneyInput } from '../format.ts';

interface Props {
  label: string;
  value: Minor;
  onCommit: (value: Minor) => void;
  disabled?: boolean;
}

/**
 * An inline money field that saves when you press Enter or leave it.
 * "+50" or "-20" changes the amount by that much, and sums such as "120+35"
 * are worked out. Escape, or typing something that isn't a number, puts the
 * old value back.
 */
export function MoneyInput({ label, value, onCommit, disabled }: Props) {
  const [text, setText] = useState(toDecimalString(value));
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    // The saved value changed underneath us (for example after a refetch).
    setLastValue(value);
    setText(toDecimalString(value));
  }

  const commit = () => {
    // Left as it was: a negative amount would otherwise read as taking that much away.
    if (text === toDecimalString(value)) return;
    const parsed = evaluateMoneyInput(text, value);
    if (parsed === null) {
      setText(toDecimalString(value));
      return;
    }
    setText(toDecimalString(parsed));
    if (parsed !== value) onCommit(parsed);
  };

  return (
    <Input
      aria-label={label}
      value={text}
      disabled={disabled}
      size="small"
      inputMode="decimal"
      style={{ textAlign: 'right' }}
      onChange={(event) => {
        setText(event.currentTarget.value);
      }}
      onFocus={(event) => {
        event.currentTarget.select();
      }}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
        if (event.key === 'Escape') setText(toDecimalString(value));
      }}
    />
  );
}
