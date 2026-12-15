import { TextInput } from '@mantine/core';
import { toDecimalString, type Minor } from '@budget/core';
import { useState } from 'react';
import { parseMoneyInput } from '../format.ts';

interface Props {
  label: string;
  value: Minor;
  onCommit: (value: Minor) => void;
  disabled?: boolean;
}

/**
 * An inline money field that saves when you press Enter or leave it.
 * Typing something that isn't a number puts the old value back.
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
    const parsed = parseMoneyInput(text);
    if (parsed === null) {
      setText(toDecimalString(value));
      return;
    }
    setText(toDecimalString(parsed));
    if (parsed !== value) onCommit(parsed);
  };

  return (
    <TextInput
      aria-label={label}
      value={text}
      disabled={disabled}
      size="xs"
      inputMode="decimal"
      styles={{ input: { textAlign: 'right' } }}
      onChange={(event) => setText(event.currentTarget.value)}
      onFocus={(event) => event.currentTarget.select()}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
      }}
    />
  );
}
