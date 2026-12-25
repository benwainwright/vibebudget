import { useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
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
  if (error) {
    return { status: 'failed', message: description ?? `Monzo refused access (${error}).` };
  }
  if (!reference) {
    return { status: 'failed', message: 'Monzo did not send a reference back.' };
  }
  return { status: 'working' };
}

const failureState = (error: unknown): State => {
  const { message } = error as Error;
  const isWaiting = error instanceof ApiError && error.code === 'approval_pending';
  return { status: isWaiting ? 'approve' : 'failed', message };
};

function useCompleteLink(code: string | undefined, setState: (state: State) => void) {
  const queryClient = useQueryClient();
  return useCallback(
    async (id: string) => {
      setState({ status: 'working' });
      try {
        const { accountIds } = await unwrap(client.bank.links[':id'].complete.$post({ param: { id }, json: { code } }));
        setState({ status: 'done', count: accountIds.length });
        await queryClient.invalidateQueries();
      } catch (error) {
        setState(failureState(error));
      }
    },
    [code, queryClient, setState],
  );
}

export function useBankCallbackPage() {
  const [parameters] = useSearchParams();
  const reference = parameters.get('state');
  const error = parameters.get('error');
  const [state, setState] = useState<State>(() => initialState({ reference, error, description: parameters.get('error_description') }));
  const started = useRef(false);
  const complete = useCompleteLink(parameters.get('code') ?? undefined, setState);
  useEffect(() => {
    if (!reference || error || started.current) {
      return;
    }
    started.current = true;
    void complete(reference);
  }, [reference, error, complete]);
  return { reference, state, complete };
}
