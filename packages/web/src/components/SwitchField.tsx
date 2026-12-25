import { hasContent } from '#src/lib/has-content.ts';
import { type ReactNode, useId } from 'react';
import { Switch } from 'antd';
import { definedOnly } from '@budget/core';
import { Muted } from './Muted.tsx';

interface SwitchFieldProperties {
  readonly label: ReactNode;
  readonly description?: ReactNode;
  readonly checked: boolean;
  readonly onChange: (isChecked: boolean) => void;
  readonly disabled?: boolean;
}

export function SwitchField({ label, description, checked, onChange, disabled }: SwitchFieldProperties) {
  const id = useId();
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
      <Switch id={id} checked={checked} {...definedOnly({ disabled })} onChange={onChange} style={{ marginTop: 2 }} />
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <label htmlFor={id}>{label}</label>
        {hasContent(description) && <Muted small>{description}</Muted>}
      </div>
    </div>
  );
}
