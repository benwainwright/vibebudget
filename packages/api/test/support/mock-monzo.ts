import { MonzoClient } from '#src/monzo/client.ts';
import { createMonzoMock } from '#src/monzo/mock-bank/create-monzo-mock.ts';
import { NOW } from './now.ts';

export function mockMonzo(
  today: () => Date = () => NOW,
  now: () => number = () => today().getTime(),
) {
  const bank = createMonzoMock({ today });
  const client = new MonzoClient({
    now,
    clientId: 'client-id',
    clientSecret: 'client-secret',
    apiUrl: 'http://monzo.test/',
    authUrl: 'http://monzo.test/auth',
    fetch: (input, init) =>
      Promise.resolve(bank.request((input as string).replace('http://monzo.test', ''), init)),
  });
  return { bank, client };
}
