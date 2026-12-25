import { type Minor, toDecimalString, definedOnly } from '@budget/core';
import { useState } from 'react';
import { evaluateMoneyInput } from '../../lib/money-input.ts';
import { Input } from 'antd';

interface Properties {
  label: string;
  value: Minor;
  onCommit: (value: Minor) => void;
  disabled?: boolean;
}

export function MoneyInput({ label, value, onCommit, disabled }: Properties) {
  const [text, setText] = useState(toDecimalString(value));
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    setText(toDecimalString(value));
  }

  const commit = () => {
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
      {...definedOnly({ disabled })}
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
