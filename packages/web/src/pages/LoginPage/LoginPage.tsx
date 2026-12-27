import { hasText } from '@budget/core';
import { SignInPassword } from './SignInPassword.tsx';
import { NameField } from './NameField.tsx';
import { Flex, Card, Typography, Button } from 'antd';
import { Notice } from '#src/components/core/Notice.tsx';
import { Muted } from '#src/components/core/Muted.tsx';

import { useLoginPage } from './useLoginPage.ts';

export interface LoginPageProperties {
  readonly onSignedIn: () => void;
}

export function LoginPage({ onSignedIn }: LoginPageProperties) {
  const { name, setName, password, setPassword, error, busy, submit } = useLoginPage({
    onSignedIn,
  });

  return (
    <Flex
      component="main"
      justify="center"
      align="center"
      style={{ minHeight: '100vh', background: '#f5f5f5' }}
    >
      <Card style={{ width: '22.5rem', maxWidth: '100%' }}>
        <form onSubmit={submit}>
          <Flex vertical gap={16}>
            <div>
              <Typography.Title level={1} style={{ margin: 0 }}>
                Budget
              </Typography.Title>
              <Muted>Give every pound a job.</Muted>
            </div>
            {hasText(error) && <Notice type="error" title={error} />}
            <NameField name={name} setName={setName} />
            <SignInPassword password={password} setPassword={setPassword} />
            <Button type="primary" htmlType="submit" loading={busy}>
              Sign in
            </Button>
          </Flex>
        </form>
      </Card>
    </Flex>
  );
}
