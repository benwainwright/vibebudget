import { hasText, getMessage } from '@budget/core';
import { useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { unwrap } from '#src/api/unwrap.ts';
import { client } from '#src/api/client.ts';
import { ApiError } from '#src/api/api-error.ts';
import type { InitialStateInput } from './BankCallbackPage.tsx';

type State =
  | { status: 'working' }
  | { status: 'approve'; message: string }
  | { status: 'done'; count: number }
  | { status: 'failed'; message: string };

function buildInitialState({ reference, error, description }: InitialStateInput): State {
  if (hasText(error)) {
    return { status: 'failed', message: description ?? `Monzo refused access (${error}).` };
  }
  if (!hasText(reference)) {
    return { status: 'failed', message: 'Monzo didn’t send a reference back.' };
  }
  return { status: 'working' };
}

const buildFailureState = (error: unknown): State => {
  const isWaiting = error instanceof ApiError && error.code === 'approval_pending';
  return { status: isWaiting ? 'approve' : 'failed', message: getMessage(error) };
};

function useCompleteLink(code: string | undefined, setState: (state: State) => void) {
  const queryClient = useQueryClient();
  return async (id: string) => {
    setState({ status: 'working' });
    try {
      const { accountIds } = await unwrap(client.bank.links[':id'].complete.$post({ param: { id }, json: { code } }));
      setState({ status: 'done', count: accountIds.length });
      await queryClient.invalidateQueries();
    } catch (error) {
      setState(buildFailureState(error));
    }
  };
}

export function useBankCallbackPage() {
  const [parameters] = useSearchParams();
  const reference = parameters.get('state');
  const error = parameters.get('error');
  const [state, setState] = useState<State>(() =>
    buildInitialState({ reference, error, description: parameters.get('error_description') }),
  );
  const started = useRef(false);
  const complete = useCompleteLink(parameters.get('code') ?? undefined, setState);
  useEffect(() => {
    if (!hasText(reference) || hasText(error) || started.current) {
      return;
    }
    started.current = true;
    void complete(reference);
  }, [reference, error, complete]);
  return { reference, state, complete };
}
