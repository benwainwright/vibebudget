import { PanelForm } from '#src/components/core/PanelForm/PanelForm.tsx';
import { FocusOnceOpen } from '#src/components/core/FocusOnceOpen/FocusOnceOpen.tsx';
import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
import { SwitchField } from '#src/components/core/SwitchField.tsx';
import { TextField } from '#src/components/core/TextField.tsx';
import type { useAccessTokens } from './useAccessTokens.ts';
import { useTokenForm } from './useTokenForm.ts';

interface TokenFormProperties extends Readonly<Pick<ReturnType<typeof useAccessTokens>, 'create'>> {
  readonly onCancel: () => void;
}

export function TokenForm({ create, onCancel }: TokenFormProperties) {
  const { name, setName, canChange, setCanChange, problem, submit } = useTokenForm({ create });
  return (
    <PanelForm
      onSubmit={submit}
      aria-label="Add token"
      buttons={<FormButtons needsConnection save="Add" entered={[name, canChange]} onCancel={onCancel} isSaving={create.isPending} />}
    >
      <FocusOnceOpen>
        <TextField label="Name" placeholder="e.g. Statement check" value={name} onChange={setName} maxLength={100} error={problem} />
      </FocusOnceOpen>
      <SwitchField label="Can change data" description="Off, it can only read." checked={canChange} onChange={setCanChange} />
    </PanelForm>
  );
}
