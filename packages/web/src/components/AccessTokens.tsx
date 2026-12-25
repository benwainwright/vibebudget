import type { AccessToken } from '@budget/core';
import { KeyOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Checkbox, Flex, Popconfirm, Tag, Typography } from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { client, unwrap } from '../api.ts';
import { formatDate } from '../format.ts';
import { notifyError, notifySuccess } from '../notify.ts';
import { Muted, TextField } from '../ui.tsx';

const KEY = ['access-tokens'];

/** One token: what it's for, what it can do, and when it was last used. */
function TokenRow({ token, onRevoke }: { token: AccessToken; onRevoke: () => void }) {
  return (
    <Flex justify="space-between" align="center" gap={12} wrap role="listitem" aria-label={token.name}>
      <Flex vertical gap={2}>
        <Flex gap={8} align="center">
          <Typography.Text strong>{token.name}</Typography.Text>
          <Tag color={token.canChange ? 'orange' : 'blue'}>{token.canChange ? 'Can change data' : 'Read only'}</Tag>
        </Flex>
        <Muted small>
          Made {formatDate(token.createdAt.slice(0, 10))} ·{' '}
          {token.lastUsedAt ? `last used ${formatDate(token.lastUsedAt.slice(0, 10))}` : 'never used'}
        </Muted>
      </Flex>
      <Popconfirm
        title={`Revoke ${token.name}?`}
        description="Anything using it stops working."
        okText="Revoke"
        okButtonProps={{ danger: true }}
        onConfirm={onRevoke}
      >
        <Button danger size="small">
          Revoke
        </Button>
      </Popconfirm>
    </Flex>
  );
}

/**
 * Tokens that let a program or script use the app's API, such as one
 * checking balances against a bank statement. Each is shown only once.
 */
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
