import { NameForm } from '../NameForm/NameForm.tsx';
import { FocusOnceOpen } from '../../FocusOnceOpen/FocusOnceOpen.tsx';
import { TextField } from '../../TextField/TextField.tsx';
import { useNewForm } from './useNewForm.ts';

interface NewFormProperties {
  readonly onAdd: (name: string) => void;
  readonly onClose: () => void;
}

export function NewForm({ onAdd, onClose }: NewFormProperties) {
  const { name, setName } = useNewForm();
  return (
    <NameForm name={name} submit="Add" onSubmit={onAdd} onClose={onClose}>
      <FocusOnceOpen>
        <TextField label="Name" value={name} onChange={setName} />
      </FocusOnceOpen>
    </NameForm>
  );
}
