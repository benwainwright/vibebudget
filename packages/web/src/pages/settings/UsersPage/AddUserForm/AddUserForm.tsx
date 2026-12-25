import { Flex, Button } from 'antd';
import { FocusOnceOpen } from '../../../../components/FocusOnceOpen/FocusOnceOpen.tsx';
import { TextField } from '../../../../components/TextField/TextField.tsx';
import { PasswordField } from '../../../../components/PasswordField/PasswordField.tsx';
import { Muted } from '../../../../components/Muted/Muted.tsx';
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
        <Button type="primary" htmlType="submit" loading={add.isPending}>
          Add user
        </Button>
      </Flex>
    </form>
  );
}
