import type { User } from '@budget/core';

import { Flex, Button } from 'antd';
import { FocusOnceOpen } from '#src/components/FocusOnceOpen/FocusOnceOpen.tsx';
import { PasswordField } from '#src/components/PasswordField.tsx';
import { Muted } from '#src/components/Muted.tsx';
import { useResetPasswordForm } from './useResetPasswordForm.ts';

export interface ResetPasswordFormProperties {
  readonly user: User;
  readonly onDone: () => void;
}

export function ResetPasswordForm({ user, onDone }: ResetPasswordFormProperties) {
  const { password, setPassword, reset, submit } = useResetPasswordForm({ user, onDone });
  return (
    <form onSubmit={submit}>
      <Flex vertical gap={16}>
        <FocusOnceOpen>
          <PasswordField label="New password" value={password} onChange={setPassword} isNew />
        </FocusOnceOpen>
        <Muted small>It signs them out everywhere, so tell them what it is.</Muted>
        <Button type="primary" htmlType="submit" loading={reset.isPending}>
          Set password
        </Button>
      </Flex>
    </form>
  );
}
