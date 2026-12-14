import { Alert, Button, Group, Loader, Stack, Text, Title } from '@mantine/core';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { client, unwrap } from '../api.ts';

type State = { status: 'working' } | { status: 'done'; count: number } | { status: 'failed'; message: string };

/** The bank sends the browser back here (with ?ref=...) once access is approved. */
export function BankCallbackPage() {
  const [params] = useSearchParams();
  const reference = params.get('ref');
  const queryClient = useQueryClient();
  const [state, setState] = useState<State>(
    reference ? { status: 'working' } : { status: 'failed', message: 'The bank did not send a reference back.' },
  );
  const started = useRef(false);

  useEffect(() => {
    // Only complete the link once, even when React runs effects twice in development.
    if (!reference || started.current) return;
    started.current = true;
    unwrap(client.bank.links[':id'].complete.$post({ param: { id: reference } }))
      .then(({ accountIds }) => {
        setState({ status: 'done', count: accountIds.length });
        return queryClient.invalidateQueries();
      })
      .catch((error: Error) => setState({ status: 'failed', message: error.message }));
  }, [reference, queryClient]);

  return (
    <Stack maw={520}>
      <Title order={2}>Linking your bank</Title>
      {state.status === 'working' && (
        <Group>
          <Loader size="sm" />
          <Text>Importing your accounts and transactions…</Text>
        </Group>
      )}
      {state.status === 'done' && (
        <Alert color="teal" title="Bank linked">
          Linked {state.count} account{state.count === 1 ? '' : 's'}. New transactions will sync every day. Give each one
          a category, and categorise income as “Ready to Assign”.
        </Alert>
      )}
      {state.status === 'failed' && (
        <Alert color="red" title="Linking failed">
          {state.message}
        </Alert>
      )}
      {state.status !== 'working' && (
        <Group>
          <Button component={Link} to="/accounts">
            Go to accounts
          </Button>
        </Group>
      )}
    </Stack>
  );
}
