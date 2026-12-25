import { useQueryClient, useQuery, useMutation } from '@tanstack/react-query';
import { unwrap } from '../../api/unwrap.ts';
import { client } from '../../api/client.ts';
import { useState } from 'react';
import { notifyError, notifySuccess } from '../../notify/notify.ts';
import type { AccessToken } from '@budget/core';
import { Card, Flex, Typography, Alert, Checkbox, Button } from 'antd';
import { Muted } from '../Muted/Muted.tsx';
import { TextField } from '../TextField/TextField.tsx';
import { KeyOutlined } from '@ant-design/icons';
import { TokenRow } from './TokenRow/TokenRow.tsx';

const KEY = ['access-tokens'];

export function AccessTokens() {
  const queryClient = useQueryClient();
  const tokens = useQuery({ queryKey: KEY, queryFn: () => unwrap(client['access-tokens'].$get()) });
  const [name, setName] = useState('');
  const [canChange, setCanChange] = useState(false);
  const [made, setMade] = useState<string | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: KEY });

  const create = useMutation({
    mutationFn: () => unwrap(client['access-tokens'].$post({ json: { name: name.trim(), canChange } })),
    onSuccess: async (token) => {
      setMade(token.token);
      setName('');
      setCanChange(false);
      await refresh();
    },
    onError: notifyError,
  });
  const revoke = useMutation({
    mutationFn: (token: AccessToken) => unwrap(client['access-tokens'][':id'].$delete({ param: { id: token.id } })),
    onSuccess: async (_result, token) => {
      notifySuccess(`Revoked ${token.name}`);
      await refresh();
    },
    onError: notifyError,
  });

  return (
    <Card>
      <Flex vertical gap={16}>
        <Muted>
          An access token lets a program or script use this app’s API, as if signed in, by sending it as{' '}
          <Typography.Text code>Authorization: Bearer …</Typography.Text>. Keep it secret. A read-only token can’t change anything, and no
          token can make or revoke tokens.
        </Muted>
        {made && (
          <Alert
            type="success"
            title="Copy your new token now. It won’t be shown again."
            description={
              <Typography.Text code copyable={{ text: made }} data-testid="new-token" style={{ wordBreak: 'break-all' }}>
                {made}
              </Typography.Text>
            }
            closable={{
              onClose: () => {
                setMade(null);
              },
            }}
          />
        )}
        <Flex gap={12} align="end" wrap>
          <TextField label="Token name" placeholder="e.g. Statement check" value={name} onChange={setName} maxLength={100} />
          <Checkbox
            checked={canChange}
            onChange={(event) => {
              setCanChange(event.target.checked);
            }}
            style={{ marginBottom: 6 }}
          >
            Can change data
          </Checkbox>
          <Button
            type="primary"
            icon={<KeyOutlined aria-hidden />}
            disabled={name.trim() === ''}
            loading={create.isPending}
            onClick={() => {
              create.mutate();
            }}
          >
            Make a token
          </Button>
        </Flex>
        {tokens.error && <Alert type="error" title={tokens.error.message} />}
        {tokens.data?.length === 0 && <Muted small>No tokens yet.</Muted>}
        {tokens.data && tokens.data.length > 0 && (
          <Flex vertical gap={12} role="list" aria-label="Access tokens">
            {tokens.data.map((token) => (
              <TokenRow
                key={token.id}
                token={token}
                onRevoke={() => {
                  revoke.mutate(token);
                }}
              />
            ))}
          </Flex>
        )}
      </Flex>
    </Card>
  );
}
