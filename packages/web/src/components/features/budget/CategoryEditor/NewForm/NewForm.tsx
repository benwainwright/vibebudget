import { NameForm } from '#src/components/features/budget/CategoryEditor/NameForm/NameForm.tsx';
import { useNewForm } from './useNewForm.ts';

interface NewFormProperties {
  readonly onAdd: (name: string) => void;
  readonly onClose: () => void;
}

export function NewForm({ onAdd, onClose }: NewFormProperties) {
  const { name, setName } = useNewForm();
  return <NameForm name={name} setName={setName} save="Add" onSubmit={onAdd} onClose={onClose} />;
}
