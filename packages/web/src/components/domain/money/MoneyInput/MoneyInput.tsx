import { useMoneyInput } from './useMoneyInput.ts';
import { type Minor, pickDefined } from '@budget/core';

import { Input } from 'antd';

export interface Properties {
  readonly label: string;
  readonly value: Minor;
  readonly onCommit: (value: Minor) => void;
  readonly disabled?: boolean;
}

export function MoneyInput({ label, value, onCommit, disabled }: Properties) {
  const { text, setText, commit, onKeyDown } = useMoneyInput({ label, value, onCommit });

  return (
    <Input
      aria-label={label}
      data-money
      value={text}
      {...pickDefined({ disabled })}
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
      onKeyDown={onKeyDown}
    />
  );
}
