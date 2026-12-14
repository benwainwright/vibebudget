import { Alert, Button, Group, Loader, Stack, Text, Title } from '@mantine/core';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ApiError, client, unwrap } from '../api.ts';

type State =
  | { status: 'working' }
  | { status: 'approve'; message: string }
  | { status: 'done'; count: number }
  | { status: 'failed'; message: string };

function initialState(reference: string | null, error: string | null, description: string | null): State {
  if (error) return { status: 'failed', message: description ?? `The bank refused access (${error}).` };
  if (!reference) return { status: 'failed', message: 'The bank did not send a reference back.' };
  return { status: 'working' };
}

/**
 * The bank sends the browser back here once access is approved. GoCardless
 * adds ?ref=..., Enable Banking and Monzo add ?state=...&code=... (or
 * ?error=...). Monzo then also wants you to approve access in its app, so the
 * page waits for you to do that and press Continue.
 */
export function BankCallbackPage() {
  const [params] = useSearchParams();
  const reference = params.get('ref') ?? params.get('state');
  const code = params.get('code') ?? undefined;
  const error = params.get('error');
  const queryClient = useQueryClient();
  const [state, setState] = useState<State>(() => initialState(reference, error, params.get('error_description')));
  const started = useRef(false);

  const complete = useCallback(
    (id: string) => {
      setState({ status: 'working' });
      unwrap(client.bank.links[':id'].complete.$post({ param: { id }, json: { code } }))
        .then(({ accountIds }) => {
          setState({ status: 'done', count: accountIds.length });
          return queryClient.invalidateQueries();
        })
        .catch((error: Error) =>
          setState(
            error instanceof ApiError && error.code === 'approval_pending'
              ? { status: 'approve', message: error.message }
              : { status: 'failed', message: error.message },
          ),
        );
    },
    [code, queryClient],
  );

  useEffect(() => {
    // Only complete the link once, even when React runs effects twice in development.
    if (!reference || error || started.current) return;
    started.current = true;
    complete(reference);
  }, [reference, error, complete]);

  return (
    <Stack maw={520}>
      <Title order={2}>Linking your bank</Title>
      {state.status === 'working' && (
        <Group>
          <Loader size="sm" />
          <Text>Importing your accounts and transactions…</Text>
        </Group>
      )}
      {state.status === 'approve' && (
        <Alert color="blue" title="Approve access in your banking app">
          <Stack gap="sm" align="flex-start">
            <Text size="sm">{state.message}</Text>
            <Button onClick={() => complete(reference as string)}>Continue</Button>
          </Stack>
        </Alert>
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
      {(state.status === 'done' || state.status === 'failed') && (
        <Group>
          <Button component={Link} to="/accounts">
            Go to accounts
          </Button>
        </Group>
      )}
    </Stack>
  );
}
