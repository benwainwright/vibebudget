import { describe, expect, it, vi } from 'bun:test';
import { MonzoError } from '#src/monzo/monzo-error.ts';
import { MonzoProvider } from '#src/monzo/provider.ts';
import { EncryptedTokenStore } from '#src/token-store.ts';
import { mockMonzo } from './support/mock-monzo.ts';
import { now, tokens } from './support/monzo-fixtures.ts';
import { perTest } from './support/per-test.ts';
import { createRepository } from './support/repository.ts';

const held = perTest(async () => {
  const { repository } = await createRepository();
  await repository.bankLinks.createBankLink({ id: 'link', status: 'linked', externalId: 'x', historyDays: 90 });
  return { repository, store: new EncryptedTokenStore(repository, 'secret-1') };
});

describe('EncryptedTokenStore', () => {
  it('encrypts tokens and can’t read them with a different secret', async () => {
    await held.store.save('link', tokens());
    expect(await held.repository.bankLinks.getBankToken('link')).not.toContain('access');
    expect(await held.store.load('link')).toEqual(tokens());
    expect(await new EncryptedTokenStore(held.repository, 'secret-2').load('link')).toBeNull();
    expect(await held.store.load('other')).toBeNull();
  });

  it('lets one copy of the app renew a link’s tokens at a time', async () => {
    const steps: string[] = [];
    const renew = (name: string) => async () => {
      steps.push(`${name} starts`);
      await new Promise((resolve) => setTimeout(resolve, 20));
      steps.push(`${name} ends`);
    };
    const other = new EncryptedTokenStore(held.repository, 'secret-1');
    await Promise.all([held.store.renewInTurn('link', renew('one')), other.renewInTurn('link', renew('two'))]);
    const [first, second] = steps[0] === 'one starts' ? ['one', 'two'] : ['two', 'one'];
    expect(steps).toEqual([`${first} starts`, `${first} ends`, `${second} starts`, `${second} ends`]);
  });

  it('gives up, without asking you to reconnect, when another copy never finishes', async () => {
    const renew = vi.fn(() => Promise.resolve());
    await held.store.renewInTurn('link', async () => {
      await held.store.renewInTurn('another', () => Promise.resolve());
      vi.spyOn(Date, 'now').mockReturnValueOnce(0);
      await expect(held.store.renewInTurn('link', renew)).rejects.toThrow('still being renewed');
    });
    expect(renew).not.toHaveBeenCalled();
    await held.store.renewInTurn('link', renew);
    expect(renew).toHaveBeenCalledOnce();
  });

  it('spends a refresh token once when two copies of the app need it together', async () => {
    await held.store.save('link', tokens({ accessToken: 'old', refreshToken: 'r1', expiresAt: 0 }));
    const { client } = mockMonzo();
    const spent = new Set<string>();
    const refresh = vi.spyOn(client, 'refresh').mockImplementation(async (token) => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      if (spent.has(token)) {
        throw new MonzoError(401, '{}');
      }
      spent.add(token);
      return { access_token: 'fresh', refresh_token: 'r2', expires_in: 3600, user_id: 'u' };
    });
    const pots = vi.spyOn(client, 'listPots').mockResolvedValue([]);
    const copies = [1, 2].map(() => new MonzoProvider({ client, tokens: new EncryptedTokenStore(held.repository, 'secret-1'), now }));
    await Promise.all(copies.map((copy) => copy.listPots('acc', 'link')));
    expect(refresh).toHaveBeenCalledOnce();
    expect(pots.mock.calls.map(([token]) => token)).toEqual(['fresh', 'fresh']);
  });
});
