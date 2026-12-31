import { describe, expect, it } from 'bun:test';
import { EncryptedTokenStore } from '#src/token-store.ts';
import { tokens } from './support/monzo-fixtures.ts';

describe('EncryptedTokenStore', () => {
  it('encrypts tokens and can’t read them with a different secret', async () => {
    const rows = new Map<string, string>();
    const repository = {
      getBankToken: (id: string) => Promise.resolve(rows.get(id) ?? null),
      saveBankToken: (id: string, encrypted: string) => {
        rows.set(id, encrypted);

        return Promise.resolve();
      },
    };
    const store = new EncryptedTokenStore(repository, 'secret-1');
    await store.save('link', tokens());
    expect(rows.get('link')).not.toContain('access');
    expect(await store.load('link')).toEqual(tokens());
    expect(await new EncryptedTokenStore(repository, 'secret-2').load('link')).toBeNull();
    expect(await store.load('other')).toBeNull();
  });
});
