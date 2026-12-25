import { useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useState, useRef, useCallback, useEffect } from 'react';
import { unwrap } from '../../api/unwrap.ts';
import { client } from '../../api/client.ts';
import { ApiError } from '../../api/api-error.ts';
import { type InitialStateInput } from './BankCallbackPage.tsx';

type State =
  | { status: 'working' }
  | { status: 'approve'; message: string }
  | { status: 'done'; count: number }
  | { status: 'failed'; message: string };

function initialState({ reference, error, description }: InitialStateInput): State {
  if (error) return { status: 'failed', message: description ?? `Monzo refused access (${error}).` };
  if (!reference) return { status: 'failed', message: 'Monzo did not send a reference back.' };
  return { status: 'working' };
}

export function useBankCallbackPage() {
  const [parameters] = useSearchParams();
  const reference = parameters.get('state');
  const code = parameters.get('code') ?? undefined;
  const error = parameters.get('error');
  const queryClient = useQueryClient();
  const [state, setState] = useState<State>(() => initialState({ reference, error, description: parameters.get('error_description') }));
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
    if (!reference || error || started.current) return;
    started.current = true;
    complete(reference);
  }, [reference, error, complete]);
  return { reference, state, complete };
}
