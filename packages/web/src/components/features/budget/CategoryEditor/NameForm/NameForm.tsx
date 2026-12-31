import { PanelForm } from '#src/components/core/PanelForm/PanelForm.tsx';
import type { ReactNode } from 'react';
import { FocusOnceOpen } from '#src/components/core/FocusOnceOpen/FocusOnceOpen.tsx';
import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
import { TextField } from '#src/components/core/TextField.tsx';
import { useNameForm } from './useNameForm.ts';

export interface NameFormProperties {
  readonly name: string;
  readonly setName: (name: string) => void;
  readonly save: string;
  readonly also?: readonly unknown[];
  readonly onSubmit: (name: string) => void;
  readonly onClose: () => void;
  readonly remove?: ReactNode;
  readonly children?: ReactNode;
}

const NOTHING_ELSE: readonly unknown[] = [];

export function NameForm({ name, setName, save, also = NOTHING_ELSE, onSubmit, onClose, remove, children }: NameFormProperties) {
  const { error, submit } = useNameForm({ name, onSubmit, onClose });
  return (
    <PanelForm onSubmit={submit} buttons={<FormButtons save={save} entered={[name, ...also]} onCancel={onClose} extra={remove} />}>
      <FocusOnceOpen isWanted={save === 'Add'}>
        <TextField label="Name" value={name} onChange={setName} error={error} />
      </FocusOnceOpen>
      {children}
    </PanelForm>
  );
}
