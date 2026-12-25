import { useState, type FormEvent } from 'react';
import { unwrap } from '../../api/unwrap.ts';
import { client } from '../../api/client.ts';
import { tokenStore } from '../../api/token-store.ts';
import { Flex, Card, Typography, Alert, Input, Button } from 'antd';
import { Muted } from '../../components/Muted/Muted.tsx';
import { Field } from '../../components/Field/Field.tsx';

export function LoginPage({ onSignedIn }: { onSignedIn: () => void }) {
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { token } = await unwrap(client.auth.login.$post({ json: { name, password } }));
      tokenStore.set(token);
      onSignedIn();
    } catch (error_) {
      setError((error_ as Error).message);
      setBusy(false);
    }
  };

  return (
    <Flex justify="center" align="center" style={{ minHeight: '100vh', background: '#f5f5f5' }}>
      <Card style={{ width: 360 }}>
        <form onSubmit={submit}>
          <Flex vertical gap={16}>
            <div>
              <Typography.Title level={2} style={{ margin: 0 }}>
                Budget
              </Typography.Title>
              <Muted>Give every pound a job.</Muted>
            </div>
            {error && <Alert type="error" title={error} />}
            <Field label="Name" required>
              {(id) => (
                <Input
                  id={id}
                  value={name}
                  onChange={(event) => {
                    setName(event.currentTarget.value);
                  }}
                  autoComplete="username"
                  autoCapitalize="none"
                  required
                  autoFocus
                />
              )}
            </Field>
            <Field label="Password" required>
              {(id) => (
                <Input.Password
                  id={id}
                  value={password}
                  onChange={(event) => {
                    setPassword(event.currentTarget.value);
                  }}
                  autoComplete="current-password"
                  required
                />
              )}
            </Field>
            <Button type="primary" htmlType="submit" loading={busy}>
              Sign in
            </Button>
          </Flex>
        </form>
      </Card>
    </Flex>
  );
}
