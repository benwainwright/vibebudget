import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
import type { User } from '@budget/core';

import { Flex } from 'antd';
import { FocusOnceOpen } from '#src/components/core/FocusOnceOpen/FocusOnceOpen.tsx';
import { PasswordField } from '#src/components/core/PasswordField.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import { useResetPasswordForm } from './useResetPasswordForm.ts';

export interface ResetPasswordFormProperties {
  readonly user: User;
  readonly onDone: () => void;
}

export function ResetPasswordForm({ user, onDone }: ResetPasswordFormProperties) {
  const { password, setPassword, reset, problems, show, submit } = useResetPasswordForm({
    user,
    onDone,
  });
  return (
    <form onSubmit={submit}>
      <Flex vertical gap={16}>
        <FocusOnceOpen>
          <PasswordField
            label="New password"
            value={password}
            onChange={setPassword}
            error={show(problems['password'])}
            isNew
          />
        </FocusOnceOpen>
        <Muted small>It signs them out everywhere, so tell them what it is.</Muted>
        <FormButtons save="Save" onCancel={onDone} isSaving={reset.isPending} />
      </Flex>
    </form>
  );
}
