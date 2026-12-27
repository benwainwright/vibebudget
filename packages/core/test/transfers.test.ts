import { describe, expect, it } from 'vitest';
import { TRANSFER_CATEGORY_ID, TRANSFER_PAYEE, withShownPayee } from '#src/index.ts';

describe('withShownPayee', () => {
  it('names a transfer Transfer, keeping what the bank called it', () => {
    const transfer = { payee: 'To Savings', categoryId: TRANSFER_CATEGORY_ID };
    const shown = {
      payee: TRANSFER_PAYEE,
      originalPayee: 'To Savings',
      categoryId: TRANSFER_CATEGORY_ID,
    };
    expect(withShownPayee(transfer)).toEqual(shown);
    expect(withShownPayee(shown)).toEqual(shown);
  });

  it('gives back the bank’s name once it’s no longer a transfer', () => {
    expect(
      withShownPayee({ payee: TRANSFER_PAYEE, originalPayee: 'To Savings', categoryId: 'fun' }),
    ).toStrictEqual({
      payee: 'To Savings',
      categoryId: 'fun',
    });
    expect(withShownPayee({ payee: 'Tesco', categoryId: null })).toStrictEqual({
      payee: 'Tesco',
      categoryId: null,
    });
  });
});
