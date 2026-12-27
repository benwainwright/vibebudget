import { PanelForm } from '#src/components/core/PanelForm/PanelForm.tsx';
import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
import type { User } from '@budget/core';

import { FocusOnceOpen } from '#src/components/core/FocusOnceOpen/FocusOnceOpen.tsx';
import { PasswordField } from '#src/components/core/PasswordField.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import { useResetPasswordForm } from './useResetPasswordForm.ts';

export interface ResetPasswordFormProperties {
  readonly user: User;
  readonly onDone: () => void;
}

export function ResetPasswordForm({ user, onDone }: ResetPasswordFormProperties) {
  const { password, setPassword, reset, problems, show, submit } = useResetPasswordForm({ user, onDone });
  return (
    <PanelForm
      onSubmit={submit}
      buttons={<FormButtons needsConnection save="Save" entered={[password]} onCancel={onDone} isSaving={reset.isPending} />}
    >
      <FocusOnceOpen>
        <PasswordField label="New password" value={password} onChange={setPassword} error={show(problems['password'])} isNew />
      </FocusOnceOpen>
      <Muted small>It signs them out everywhere, so tell them what it is.</Muted>
    </PanelForm>
  );
}
