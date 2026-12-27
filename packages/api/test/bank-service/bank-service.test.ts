import { describe, expect, it } from 'vitest';
import { BankService } from '#src/bank-service/bank-service.ts';
import type { AccountReading, MonzoProvider, ReadInput } from '#src/monzo/provider.ts';
import { textMatching } from '#test/support/matchers.ts';
import { NOW } from '#test/support/now.ts';
import { perTest } from '#test/support/per-test.ts';
import { createRepository } from '#test/support/repository.ts';

function stubMonzo(reading: Partial<AccountReading> = {}) {
  const asked: (string | undefined)[] = [];
  const stub = {
    startLink: () => ({
      url: 'https://monzo.test',
      externalId: 'redirect',
      accessExpiresAt: '2027-03-14T12:00:00.000Z',
      historyDays: 90,
    }),
    completeLink: () =>
      Promise.resolve({
        externalId: 'user',
        accounts: [{ externalId: 'ext-1', name: 'Monzo Current Account', currency: 'GBP' }],
      }),
    allPots: () => Promise.resolve([]),
    read: ({ dateFrom }: ReadInput) => {
      asked.push(dateFrom);
      return Promise.resolve({ transactions: [], pending: [], balance: 0, ...reading });
    },
  };
  return { asked, stub, monzo: stub as unknown as MonzoProvider };
}

const held = perTest(createRepository);

async function startLink(service: BankService): Promise<string> {
  await service.startLink('https://budget.test');
  const [link] = await held.repository['database'].query.bankLinks.findMany();
  return link!.id;
}

describe('BankService', () => {
  it('imports an account with no balance or history, and re-links an existing account', async () => {
    const service = new BankService({
      repository: held.repository,
      monzo: stubMonzo().monzo,
      now: () => NOW,
    });
    const link = await startLink(service);
    const first = await service.completeLink(link);
    const [account] = await held.repository.accounts.listAccounts();
    expect(account).toMatchObject({ name: 'Monzo Current Account', currency: 'GBP', balance: 0 });

    await held.repository.accounts.updateAccount(account!.id, { closed: true });
    const second = await service.completeLink(link);
    expect(second.accountIds).toEqual(first.accountIds);
    expect(await held.repository.accounts.getAccount(account!.id)).toHaveProperty('closed', false);
  });

  it('looks back five weeks on a full sync, for payments listed late', async () => {
    let now = NOW;
    const { asked, monzo } = stubMonzo();
    const service = new BankService({ repository: held.repository, monzo, now: () => now });
    const { accountIds } = await service.completeLink(await startLink(service));
    now = new Date('2026-12-23T12:00:00Z');
    await service.syncAccount(accountIds[0]!, { full: true });
    await service.syncAccount(accountIds[0]!, { full: true });
    expect(asked).toEqual([undefined, '2026-11-09', '2026-11-18']);
  });

  it('dates the starting balance today when there is no history', async () => {
    const service = new BankService({
      repository: held.repository,
      monzo: stubMonzo({ balance: 1000 }).monzo,
      now: () => NOW,
    });
    await service.completeLink(await startLink(service));
    expect(await held.repository.transactions.listTransactions()).toEqual([
      expect.objectContaining({ date: '2026-12-14', amount: 1000, payee: 'Starting balance' }),
    ]);
  });

  it('keeps syncing other accounts when one fails', async () => {
    const { stub, monzo } = stubMonzo();
    const read = stub.read;
    stub.read = (input) => {
      if (input.accountId === 'broken') {
        throw new Error('Monzo is down');
      }
      return Promise.resolve(read(input));
    };
    const service = new BankService({ repository: held.repository, monzo, now: () => NOW });
    await held.repository.bankLinks.createBankLink({
      id: 'l',
      externalId: 'user',
      status: 'linked',
      historyDays: 90,
    });
    const add = (externalId: string) =>
      held.repository.bankLinks.createLinkedAccount({
        name: externalId,
        currency: 'GBP',
        bankLinkId: 'l',
        externalId,
      });
    const broken = await add('broken');
    const working = await add('working');
    const results = await service.syncAll();
    expect(results).toHaveLength(2);
    expect(results).toContainEqual({ accountId: broken, imported: 0, error: 'Monzo is down' });
    expect(results).toContainEqual({ accountId: working, imported: 0 });
  });

  it('leaves linked accounts alone when Monzo is no longer set up', async () => {
    const linked = new BankService({
      repository: held.repository,
      monzo: stubMonzo().monzo,
      now: () => NOW,
    });
    const { accountIds } = await linked.completeLink(await startLink(linked));
    const service = new BankService({ repository: held.repository, monzo: null });
    expect(service.enabled).toBe(false);
    expect(await service.ensureWebhooks('https://budget.test')).toEqual([]);
    expect(await service.potAccountIds()).toEqual([]);
    expect(await service.accountsWithPots()).toEqual([]);
    await expect(service.pots(accountIds[0]!)).rejects.toThrow(
      'That account has no pots the app can use.',
    );
    expect(await service.syncAll()).toEqual([
      { accountId: accountIds[0], imported: 0, error: textMatching(/MONZO_CLIENT_ID/) },
    ]);
  });

  it('uses the current time by default', async () => {
    const service = new BankService({ repository: held.repository, monzo: stubMonzo().monzo });
    const { accountIds } = await service.completeLink(await startLink(service));
    const { lastSyncedAt } = await held.repository.accounts.getAccount(accountIds[0]!);
    expect(Math.abs(Date.now() - Date.parse(lastSyncedAt!))).toBeLessThan(60_000);
  });
});
