import { beforeEach, describe, expect, it } from 'vitest';
import { BankService } from '../src/bank-service/index.ts';
import type { AccountReading, MonzoProvider } from '../src/monzo/provider.ts';
import type { Repository } from '../src/repository/index.ts';
import { createRepository, NOW } from './helpers.ts';

/** A hand-rolled Monzo for the cases the mock doesn't cover: one account, with nothing in it unless told otherwise. */
function stubMonzo(reading: Partial<AccountReading> = {}) {
  const asked: (string | undefined)[] = [];
  const stub = {
    startLink: () => ({ url: 'https://monzo.test', externalId: 'redirect', accessExpiresAt: '2027-03-14T12:00:00.000Z', historyDays: 90 }),
    completeLink: async () => ({ externalId: 'user', accounts: [{ externalId: 'ext-1', name: 'Monzo Current Account', currency: 'GBP' }] }),
    allPots: async () => [],
    read: async (_id: string, dateFrom: string | undefined) => {
      asked.push(dateFrom);
      return { transactions: [], pending: [], balance: 0, ...reading };
    },
  };
  return { asked, stub, monzo: stub as unknown as MonzoProvider };
}

let repository: Repository;
beforeEach(async () => {
  ({ repository } = await createRepository());
});

/** Starts linking, and returns our reference for the link. */
async function startLink(service: BankService): Promise<string> {
  await service.startLink('https://budget.test');
  const [link] = await repository['db'].query.bankLinks.findMany();
  return link!.id;
}

describe('BankService', () => {
  it('imports an account with no balance or history, and re-links an existing account', async () => {
    const service = new BankService(repository, stubMonzo().monzo, () => NOW);
    const link = await startLink(service);
    const first = await service.completeLink(link);
    const [account] = await repository.accounts.listAccounts();
    expect(account).toMatchObject({ name: 'Monzo Current Account', currency: 'GBP', balance: 0 });

    await repository.accounts.updateAccount(account!.id, { closed: true });
    const second = await service.completeLink(link);
    expect(second.accountIds).toEqual(first.accountIds);
    expect((await repository.accounts.getAccount(account!.id)).closed).toBe(false);
  });

  it('looks back five weeks on a full sync, for payments listed late', async () => {
    let now = NOW;
    const { asked, monzo } = stubMonzo();
    const service = new BankService(repository, monzo, () => now);
    const { accountIds } = await service.completeLink(await startLink(service));
    now = new Date('2026-12-23T12:00:00Z');
    await service.syncAccount(accountIds[0]!, { full: true });
    await service.syncAccount(accountIds[0]!, { full: true });
    expect(asked).toEqual([undefined, '2026-11-09', '2026-11-18']);
  });

  it('dates the starting balance today when there is no history', async () => {
    const service = new BankService(repository, stubMonzo({ balance: 1000 }).monzo, () => NOW);
    await service.completeLink(await startLink(service));
    expect(await repository.transactions.listTransactions()).toEqual([
      expect.objectContaining({ date: '2026-12-14', amount: 1000, payee: 'Starting balance' }),
    ]);
  });

  it('keeps syncing other accounts when one fails', async () => {
    const { stub, monzo } = stubMonzo();
    const read = stub.read;
    stub.read = async (id, dateFrom) => {
      if (id === 'broken') throw new Error('Monzo is down');
      return read(id, dateFrom);
    };
    const service = new BankService(repository, monzo, () => NOW);
    await repository.bankLinks.createBankLink({ id: 'l', externalId: 'user', status: 'linked', historyDays: 90 });
    const add = (externalId: string) =>
      repository.bankLinks.createLinkedAccount({ name: externalId, currency: 'GBP', bankLinkId: 'l', externalId });
    const broken = await add('broken');
    const working = await add('working');
    const results = await service.syncAll();
    expect(results).toHaveLength(2);
    expect(results).toContainEqual({ accountId: broken, imported: 0, error: 'Monzo is down' });
    expect(results).toContainEqual({ accountId: working, imported: 0 });
  });

  it('leaves linked accounts alone when Monzo is no longer set up', async () => {
    const linked = new BankService(repository, stubMonzo().monzo, () => NOW);
    const { accountIds } = await linked.completeLink(await startLink(linked));
    const service = new BankService(repository, null);
    expect(service.enabled).toBe(false);
    expect(await service.ensureWebhooks('https://budget.test')).toEqual([]);
    expect(await service.potAccountIds()).toEqual([]);
    expect(await service.accountsWithPots()).toEqual([]);
    await expect(service.pots(accountIds[0]!)).rejects.toThrow('That account has no pots the app can use.');
    expect(await service.syncAll()).toEqual([{ accountId: accountIds[0], imported: 0, error: expect.stringMatching(/MONZO_CLIENT_ID/) }]);
  });

  it('uses the current time by default', async () => {
    const service = new BankService(repository, stubMonzo().monzo);
    const { accountIds } = await service.completeLink(await startLink(service));
    const { lastSyncedAt } = await repository.accounts.getAccount(accountIds[0]!);
    expect(Math.abs(Date.now() - Date.parse(lastSyncedAt!))).toBeLessThan(60_000);
  });
});
