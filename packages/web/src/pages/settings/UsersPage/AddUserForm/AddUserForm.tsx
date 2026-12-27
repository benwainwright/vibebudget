import { PanelForm } from '#src/components/core/PanelForm/PanelForm.tsx';
import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
import { FocusOnceOpen } from '#src/components/core/FocusOnceOpen/FocusOnceOpen.tsx';
import { TextField } from '#src/components/core/TextField.tsx';
import { PasswordField } from '#src/components/core/PasswordField.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import { useAddUserForm } from './useAddUserForm.ts';

export interface AddUserFormProperties {
  readonly onDone: () => void;
}

export function AddUserForm({ onDone }: AddUserFormProperties) {
  const { name, setName, password, setPassword, add, problems, show, submit } = useAddUserForm({ onDone });
  return (
    <PanelForm
      onSubmit={submit}
      buttons={<FormButtons needsConnection save="Add" entered={[name, password]} onCancel={onDone} isSaving={add.isPending} />}
    >
      <FocusOnceOpen>
        <TextField
          label="Name"
          description="What they sign in with."
          value={name}
          onChange={setName}
          maxLength={100}
          error={show(problems['name'])}
        />
      </FocusOnceOpen>
      <PasswordField label="Password" value={password} onChange={setPassword} error={show(problems['password'])} isNew />
      <Muted small>Tell them both. They can change them in Settings, under Your account.</Muted>
    </PanelForm>
  );
}
