import { type ReactNode, useId } from 'react';
import { Switch } from 'antd';
import { definedOnly } from '@budget/core';
import { Muted } from '../Muted/Muted.tsx';

export function SwitchField({
  label,
  description,
  checked,
  onChange,
  disabled,
}: {
  label: ReactNode;
  description?: ReactNode;
  checked: boolean;
  onChange: (isChecked: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
      <Switch id={id} checked={checked} {...definedOnly({ disabled })} onChange={onChange} style={{ marginTop: 2 }} />
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <label htmlFor={id}>{label}</label>
        {description && <Muted small>{description}</Muted>}
      </div>
    </div>
  );
}
