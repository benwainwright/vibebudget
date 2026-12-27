import { required, connectionRequestSchema } from '@budget/core';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { browser } from '#src/lib/sent-to-monzo.ts';
import { notifyError } from '#src/notify/notify.ts';

export function useConnectPage() {
  const [parameters] = useSearchParams();
  const { data: asked } = connectionRequestSchema.safeParse(Object.fromEntries(parameters));
  const [canChange, setCanChange] = useState(true);
  const app = useQuery({
    queryKey: ['connection', asked],
    queryFn: () => unwrap(client.oauth.request.$get({ query: required(asked) })),
    enabled: asked !== undefined,
    retry: false,
  });
  const answer = useMutation({
    mutationFn: (isAllowed: boolean) =>
      unwrap(
        client.oauth.answer.$post({
          json: { request: required(asked), allow: isAllowed, canChange },
        }),
      ),
    onSuccess: ({ address }) => {
      browser.go(address);
    },
    onError: notifyError,
  });
  const problem = asked
    ? app.error?.message
    : 'This link isn’t complete. Start again from the app you want to connect.';
  return { app: app.data, problem, canChange, setCanChange, answer };
}
