import { Button, Flex, Typography } from 'antd';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { client, unwrap } from '../api.ts';
import { notifyError, notifySuccess } from '../notify.ts';
import { TextField } from '../ui.tsx';

/**
 * Takes the Monzo client someone made for themselves, with how to make one.
 * Monzo only lets a client reach the accounts of whoever made it, so each
 * person needs their own.
 */
export function MonzoClientForm() {
  const queryClient = useQueryClient();
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const save = useMutation({
    mutationFn: () => unwrap(client.me['monzo-client'].$put({ json: { clientId, clientSecret } })),
    onSuccess: async () => {
      setClientId('');
      setClientSecret('');
      notifySuccess('Monzo is ready to link');
      await Promise.all([['me'], ['bank-status']].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
    onError: notifyError,
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate();
  };

  return (
    <form onSubmit={submit}>
      <Flex vertical gap={16}>
        <Typography.Text>
          Monzo lets you use your own account with apps through a “client” that you make. It’s free and takes a couple of minutes.
        </Typography.Text>
        <ol style={{ margin: 0, paddingInlineStart: 20 }}>
          <li>
            Sign in at{' '}
            <Typography.Link href="https://developers.monzo.com" target="_blank" rel="noreferrer">
              developers.monzo.com
            </Typography.Link>{' '}
            with your Monzo email, and allow access in the Monzo app.
          </li>
          <li>Open Clients and make a new OAuth client. Any name will do.</li>
          <li>
            Set its redirect URL to{' '}
            <Typography.Text code copyable style={{ wordBreak: 'break-all' }}>
              {`${window.location.origin}/bank/callback`}
            </Typography.Text>
          </li>
          <li>Set Confidentiality to Confidential, and save it.</li>
          <li>Open it again, and copy its client ID and secret here.</li>
        </ol>
        <TextField label="Client ID" value={clientId} onChange={setClientId} maxLength={200} required />
        <TextField label="Client secret" type="password" value={clientSecret} onChange={setClientSecret} maxLength={500} required />
        <Button type="primary" htmlType="submit" loading={save.isPending} style={{ alignSelf: 'start' }}>
          Save
        </Button>
      </Flex>
    </form>
  );
}
