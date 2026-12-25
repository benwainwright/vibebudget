import { useState } from 'react';
import { NameForm } from '../NameForm/NameForm.tsx';
import { FocusOnceOpen } from '../../FocusOnceOpen/FocusOnceOpen.tsx';
import { TextField } from '../../TextField/TextField.tsx';

export function NewForm({ onAdd, onClose }: { onAdd: (name: string) => void; onClose: () => void }) {
  const [name, setName] = useState('');
  return (
    <NameForm name={name} submit="Add" onSubmit={onAdd} onClose={onClose}>
      <FocusOnceOpen>
        <TextField label="Name" value={name} onChange={setName} />
      </FocusOnceOpen>
    </NameForm>
  );
}
