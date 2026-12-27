import { Flex } from 'antd';
import type { ReactNode } from 'react';
import { FocusOnceOpen } from '#src/components/core/FocusOnceOpen/FocusOnceOpen.tsx';
import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
import { TextField } from '#src/components/core/TextField.tsx';
import { useNameForm } from './useNameForm.ts';

export interface NameFormProperties {
  readonly name: string;
  readonly setName: (name: string) => void;
  readonly save: string;
  readonly onSubmit: (name: string) => void;
  readonly onClose: () => void;
  readonly remove?: ReactNode;
  readonly children?: ReactNode;
}

export function NameForm({
  name,
  setName,
  save,
  onSubmit,
  onClose,
  remove,
  children,
}: NameFormProperties) {
  const { error, submit } = useNameForm({ name, onSubmit, onClose });
  return (
    <form onSubmit={submit}>
      <Flex vertical gap={16}>
        <FocusOnceOpen>
          <TextField label="Name" value={name} onChange={setName} error={error} />
        </FocusOnceOpen>
        {children}
        <FormButtons save={save} onCancel={onClose} extra={remove} />
      </Flex>
    </form>
  );
}
