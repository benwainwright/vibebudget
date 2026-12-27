import { describe, expect, it } from 'vitest';
import {
  accountName,
  isBooked,
  isPending,
  isPotTransfer,
  mapTransaction,
} from '#src/monzo/mapping.ts';
import { tx } from '#test/support/monzo-fixtures.ts';

describe('Monzo mapping', () => {
  it('imports settled transactions only', () => {
    expect(isBooked(tx())).toBe(true);
    expect(isBooked(tx({ settled: '' }))).toBe(false);
    expect(isBooked(tx({ settled: null }))).toBe(false);
    expect(isBooked(tx({ decline_reason: 'INSUFFICIENT_FUNDS' }))).toBe(false);
    expect(isBooked(tx({ amount: 0 }))).toBe(false);
    expect(isPending(tx({ settled: '' }))).toBe(true);
    expect(isPending(tx({ settled: '', decline_reason: 'OTHER' }))).toBe(false);
    expect(isPending(tx())).toBe(false);
  });

  it('names the payee after the merchant, the counterparty or the description', () => {
    expect(mapTransaction(tx({ merchant: { name: 'Shop' }, notes: 'birthday' }))).toEqual({
      importId: 'tx_1',
      date: '2026-12-10',
      amount: -1250,
      payee: 'Shop',
      memo: 'birthday',
    });
    expect(mapTransaction(tx({ merchant: 'merch_1', counterparty: { name: 'Sam' } })).payee).toBe(
      'Sam',
    );
    expect(mapTransaction(tx({ merchant: { name: null }, counterparty: { name: '' } })).payee).toBe(
      'SHOP 123 LONDON',
    );
    expect(mapTransaction(tx({ merchant: null, counterparty: null, notes: null })).memo).toBe('');
    expect(isPotTransfer(tx({ scheme: 'uk_retail_pot', metadata: { pot_id: 'pot_1' } }))).toBe(
      true,
    );
    expect(isPotTransfer(tx({ description: 'pot_1', metadata: { pot_id: 'pot_1' } }))).toBe(true);
    expect(isPotTransfer(tx({ metadata: {} }))).toBe(false);
    const bill = tx({ scheme: 'bacs', description: 'WATER CO', metadata: { pot_id: 'pot_1' } });
    expect(isPotTransfer(bill)).toBe(false);
    expect(mapTransaction(bill).potId).toBe('pot_1');
  });

  it('dates a payment by the day it was here, not in UTC', () => {
    expect(mapTransaction(tx({ created: '2026-06-30T23:30:00.000Z' })).date).toBe('2026-07-01');
    expect(mapTransaction(tx({ created: '2026-06-30T22:30:00.000Z' })).date).toBe('2026-06-30');
    expect(mapTransaction(tx({ created: '2026-12-31T23:30:00.000Z' })).date).toBe('2026-12-31');
  });

  it('names accounts by type and the end of the account number', () => {
    expect(
      accountName({
        id: 'a',
        description: '',
        created: '',
        type: 'uk_retail',
        account_number: '12345678',
      }),
    ).toBe('Monzo Current Account ••5678');
    expect(accountName({ id: 'a', description: '', created: '', type: 'uk_retail_joint' })).toBe(
      'Monzo Joint Account',
    );
  });
});
