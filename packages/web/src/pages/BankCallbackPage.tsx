import { Alert, Button, Flex, Spin, Typography } from 'antd';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ApiError, client, unwrap } from '../api.ts';
import { PageHeader } from '../ui.tsx';

type State =
  | { status: 'working' }
  | { status: 'approve'; message: string }
  | { status: 'done'; count: number }
  | { status: 'failed'; message: string };

function initialState(reference: string | null, error: string | null, description: string | null): State {
  if (error) return { status: 'failed', message: description ?? `Monzo refused access (${error}).` };
  if (!reference) return { status: 'failed', message: 'Monzo did not send a reference back.' };
  return { status: 'working' };
}

/**
 * Monzo sends the browser back here once you've signed in, with
 * ?state=...&code=... (or ?error=...). It then also wants you to approve
 * access in its app, so the page waits for you to do that and press Continue.
 */
export function BankCallbackPage() {
  const [params] = useSearchParams();
  const reference = params.get('state');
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
        .catch((error: Error) => {
          setState(
            error instanceof ApiError && error.code === 'approval_pending'
              ? { status: 'approve', message: error.message }
              : { status: 'failed', message: error.message },
          );
        });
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
    <Flex vertical gap={16} style={{ maxWidth: 520 }}>
      <PageHeader title="Linking Monzo" />
      {state.status === 'working' && (
        <Flex gap={12} align="center">
          <Spin size="small" />
          <Typography.Text>Importing your accounts and transactions…</Typography.Text>
        </Flex>
      )}
      {state.status === 'approve' && (
        <Alert
          type="info"
          title="Approve access in the Monzo app"
          description={
            <Flex vertical gap={8} align="flex-start">
              <Typography.Text>{state.message}</Typography.Text>
              <Button
                type="primary"
                onClick={() => {
                  complete(reference as string);
                }}
              >
                Continue
              </Button>
            </Flex>
          }
        />
      )}
      {state.status === 'done' && (
        <Alert
          type="success"
          title="Monzo linked"
          description={`Linked ${String(state.count)} account${state.count === 1 ? '' : 's'}. New transactions will sync every day. Give each one a category, and categorise income as “Ready to Assign”.`}
        />
      )}
      {state.status === 'failed' && <Alert type="error" title="Linking failed" description={state.message} />}
      {(state.status === 'done' || state.status === 'failed') && (
        <div>
          <Link to="/accounts">Go to accounts</Link>
        </div>
      )}
    </Flex>
  );
}
