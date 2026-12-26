import { FormButtons } from '#src/components/FormButtons/FormButtons.tsx';
import { Flex } from 'antd';
import { FocusOnceOpen } from '#src/components/FocusOnceOpen/FocusOnceOpen.tsx';
import { TextField } from '#src/components/TextField.tsx';
import { PasswordField } from '#src/components/PasswordField.tsx';
import { Muted } from '#src/components/Muted.tsx';
import { useAddUserForm } from './useAddUserForm.ts';

export interface AddUserFormProperties {
  readonly onDone: () => void;
}

export function AddUserForm({ onDone }: AddUserFormProperties) {
  const { name, setName, password, setPassword, add, submit } = useAddUserForm({ onDone });
  return (
    <form onSubmit={submit}>
      <Flex vertical gap={16}>
        <FocusOnceOpen>
          <TextField label="Name" description="What they sign in with." value={name} onChange={setName} maxLength={100} required />
        </FocusOnceOpen>
        <PasswordField label="Password" value={password} onChange={setPassword} isNew />
        <Muted small>Tell them both. They can change them in Settings, under Your account.</Muted>
        <FormButtons save="Add user" onCancel={onDone} isSaving={add.isPending} />
      </Flex>
    </form>
  );
}
