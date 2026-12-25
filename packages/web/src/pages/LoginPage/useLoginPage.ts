import { useState, type SubmitEvent } from 'react';
import { unwrap } from '../../api/unwrap.ts';
import { client } from '../../api/client.ts';
import { tokenStore } from '../../api/token-store.ts';
import { type LoginPageProperties } from './LoginPage.tsx';

export function useLoginPage({ onSignedIn }: LoginPageProperties) {
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const signIn = async () => {
    setBusy(true);
    setError(null);
    try {
      const { token } = await unwrap(client.auth.login.$post({ json: { name, password } }));
      tokenStore.set(token);
      onSignedIn();
    } catch (error_) {
      setError((error_ as Error).message);
      setBusy(false);
    }
  };
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    void signIn();
  };
  return { name, setName, password, setPassword, error, busy, submit };
}
