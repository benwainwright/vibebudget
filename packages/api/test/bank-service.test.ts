import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BankService } from '../src/bank-service.ts';
import { GoCardlessProvider } from '../src/gocardless/provider.ts';
import type { GoCardlessClient, GcRequisition, GcTransaction } from '../src/gocardless/client.ts';
import type { Repository } from '../src/repository/index.ts';
import { createRepository, NOW } from './helpers.ts';

/** A hand-rolled GoCardless stub for the cases the mock bank doesn't cover. */
function stubClient(overrides: Partial<Record<keyof GoCardlessClient, unknown>> = {}) {
  const requisition: GcRequisition = { id: 'req', status: 'LN', link: 'https://bank.test/consent', reference: '', accounts: ['ext-1'] };
  const booked: GcTransaction[] = [];
  return {
    booked,
    client: {
      listInstitutions: async () => [
        { id: 'B', name: 'Zed Bank', logo: '', transaction_total_days: '90', countries: ['GB'] },
        { id: 'A', name: 'Alpha Bank', logo: '', transaction_total_days: 540, countries: ['GB'] },
      ],
      getInstitution: async () => ({ id: 'A', name: 'Alpha Bank', logo: '', transaction_total_days: '', countries: ['GB'] }),
      createAgreement: async (input: { maxHistoricalDays: number; accessValidForDays: number }) => ({
        id: 'agr',
        max_historical_days: input.maxHistoricalDays,
        access_valid_for_days: input.accessValidForDays,
      }),
      createRequisition: async () => requisition,
      getRequisition: async () => requisition,
      getAccountDetails: async () => ({ account: {} }),
      getBalances: async () => ({ balances: [] }),
      getTransactions: async () => ({ transactions: { booked } }),
      ...overrides,
    } as unknown as GoCardlessClient,
  };
}

let repository: Repository;
beforeEach(async () => {
  ({ repository } = await createRepository());
});

describe('BankService', () => {
  it('sorts institutions by name', async () => {
    const service = new BankService(repository, [new GoCardlessProvider(stubClient().client)]);
    expect((await service.institutions('GB')).map((institution) => institution.id)).toEqual(['A', 'B']);
  });

  it('falls back to 90 days of history and access when the bank does not say', async () => {
    const service = new BankService(repository, [new GoCardlessProvider(stubClient().client)], () => NOW);
    await service.startLink('A', 'https://budget.test');
    const [link] = await repository['db'].query.bankLinks.findMany();
    expect(link).toMatchObject({ historyDays: 90, institutionName: 'Alpha Bank' });
  });

  it('imports an account with no balance or history, and re-links an existing account', async () => {
    const stub = stubClient();
    const service = new BankService(repository, [new GoCardlessProvider(stub.client)], () => NOW);
    await service.startLink('A', 'https://budget.test');
    const [link] = await repository['db'].query.bankLinks.findMany();
    const first = await service.completeLink(link!.id);
    const [account] = await repository.listAccounts();
    expect(account).toMatchObject({ name: 'Alpha Bank Account', currency: 'GBP', balance: 0 });

    await repository.updateAccount(account!.id, { closed: true });
    const second = await service.completeLink(link!.id);
    expect(second.accountIds).toEqual(first.accountIds);
    expect((await repository.getAccount(account!.id)).closed).toBe(false);
  });

  it('brings in a payment the bank lists days late', async () => {
    let now = NOW;
    const stub = stubClient();
    const service = new BankService(repository, [new GoCardlessProvider(stub.client)], () => now);
    await service.startLink('A', 'https://budget.test');
    const [link] = await repository['db'].query.bankLinks.findMany();
    await service.completeLink(link!.id);
    const [account] = await repository.listAccounts();
    now = new Date('2026-12-23T12:00:00Z');
    await service.syncAccount(account!.id);

    const asked: (string | undefined)[] = [];
    stub.client.getTransactions = async (_id, dateFrom) => {
      asked.push(dateFrom);
      return { transactions: { booked: [] } };
    };
    await service.syncAccount(account!.id);
    expect(asked).toEqual(['2026-11-18']);
  });

  it('dates the starting balance today when there is no history', async () => {
    const stub = stubClient({
      getBalances: async () => ({ balances: [{ balanceType: 'expected', balanceAmount: { amount: '10.00', currency: 'GBP' } }] }),
    });
    const service = new BankService(repository, [new GoCardlessProvider(stub.client)], () => NOW);
    await service.startLink('A', 'https://budget.test');
    const [link] = await repository['db'].query.bankLinks.findMany();
    await service.completeLink(link!.id);
    expect(await repository.listTransactions()).toEqual([
      expect.objectContaining({ date: '2026-12-14', amount: 1000, payee: 'Starting balance' }),
    ]);
  });

  it('keeps syncing other accounts when one fails', async () => {
    const stub = stubClient({
      getTransactions: async () => {
        throw new Error('bank down');
      },
    });
    const service = new BankService(repository, [new GoCardlessProvider(stub.client)], () => NOW);
    const accountId = await repository.createLinkedAccount({
      name: 'X',
      currency: 'GBP',
      bankLinkId: (
        await repository.createBankLink({
          id: 'l',
          provider: 'gocardless',
          requisitionId: 'r',
          institutionId: 'A',
          institutionName: 'A',
          status: 'linked',
          historyDays: 90,
        })
      ).id,
      externalId: 'ext',
    });
    expect(await service.syncAll()).toEqual([{ accountId, imported: 0, error: 'bank down' }]);
  });
});

afterEach(() => undefined);

describe('BankService clock', () => {
  it('uses the current time by default', async () => {
    const service = new BankService(repository, [new GoCardlessProvider(stubClient().client)]);
    await service.startLink('A', 'https://budget.test');
    const [link] = await repository['db'].query.bankLinks.findMany();
    expect(new Date(link!.accessExpiresAt!.replace(' ', 'T') + ':00').getTime()).toBeGreaterThan(Date.now());
  });
});
