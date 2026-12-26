import { hasContent } from '#src/lib/has-content.ts';
import { type ReactNode, useId } from 'react';
import { Switch } from 'antd';
import { definedOnly } from '@budget/core';
import { Muted } from './Muted.tsx';
import { UnknownSwitch } from './UnknownSwitch.tsx';

interface SwitchFieldProperties {
  readonly label: ReactNode;
  readonly description?: ReactNode;
  readonly checked: boolean | undefined;
  readonly onChange: (isChecked: boolean) => void;
  readonly disabled?: boolean;
}

export function SwitchField({ label, description, checked, onChange, disabled }: SwitchFieldProperties) {
  const id = useId();
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
      <div style={{ marginTop: 2 }}>
        {checked === undefined ? (
          <UnknownSwitch />
        ) : (
          <Switch id={id} checked={checked} {...definedOnly({ disabled })} onChange={onChange} />
        )}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <label htmlFor={id}>{label}</label>
        {hasContent(description) && <Muted small>{description}</Muted>}
      </div>
    </div>
  );
}
