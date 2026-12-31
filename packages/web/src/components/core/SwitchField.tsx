import { hasContent } from '#src/lib/has-content.ts';
import { type ReactNode, useId } from 'react';
import { Switch } from 'antd';
import { pickDefined } from '@budget/core';
import { Muted } from './Muted.tsx';
import { SavedNote } from './SavedNote/SavedNote.tsx';
import type { Saving } from './SavedNote/saving.ts';
import { UnknownSwitch } from './UnknownSwitch.tsx';

interface SwitchFieldProperties {
  readonly label: ReactNode;
  readonly description?: ReactNode;
  readonly checked: boolean | undefined;
  readonly onChange: (isChecked: boolean) => void;
  readonly disabled?: boolean;
  readonly saving?: Saving;
}

export function SwitchField({ label, description, checked, onChange, disabled, saving }: SwitchFieldProperties) {
  const id = useId();
  const isDescribed = hasContent(description);
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: isDescribed ? 'flex-start' : 'center' }}>
      <div style={{ marginTop: isDescribed ? 2 : 0 }}>
        {checked === undefined ? (
          <UnknownSwitch />
        ) : (
          <Switch id={id} checked={checked} {...pickDefined({ disabled })} onChange={onChange} />
        )}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', gap: 8 }}>
          <label htmlFor={id}>{label}</label>
          {saving && <SavedNote saving={saving} />}
        </div>
        {isDescribed && <Muted small>{description}</Muted>}
      </div>
    </div>
  );
}
