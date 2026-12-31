import { describe, expect, it } from 'bun:test';
import { NO_NAMES } from '#src/query/match.ts';
import { createPossibleMatcher } from '#src/query/possible.ts';

const names = { ...NO_NAMES, payeeTags: new Map([['Tesco Stores', ['food']]]) };

const isPossible = (query: string) =>
  createPossibleMatcher([{ query }], names)([{ payee: 'Tesco Stores', memo: 'weekly shop' }]).length === 1;

const paidTo = (payee: string) => ({ payee, memo: '' });

describe('possibleMatches', () => {
  it.each([
    'payee ~ tesco',
    'payee ~~ tesko',
    'payee in [Asda, "Tesco Stores"]',
    'tesco',
    'memo = "weekly shop"',
    'text ~ weekly',
    'payee.tag = food',
    'payee is not empty',
    'not payee ~ asda',
    'amount > 5',
    'not amount > 5',
    'payee ~ tesco and amount > 5',
    'payee ~ asda or amount > 5',
    'payee ~ asda or payee ~ tesco',
    'account = Joint',
    'date >= 2026-01-01 and month = last month',
    'category = none',
    'transfer = yes',
    'not (payee ~ tesco and amount > 5)',
  ])('keeps “%s”, which could match', (query) => {
    expect(isPossible(query)).toBe(true);
  });

  it.each([
    'payee ~ asda',
    'payee ~~ waitrose',
    'payee in [Asda, Lidl]',
    'asda',
    'payee.tag = fuel',
    'memo is empty',
    'not payee ~ tesco',
    'payee ~ asda and amount > 5',
    'amount > 5 and payee ~ asda',
    'payee ~ asda or memo ~ fuel',
    'not (payee ~ tesco or amount > 5)',
    '',
    'payee ~',
  ])('leaves out “%s”, which can’t match', (query) => {
    expect(isPossible(query)).toBe(false);
  });

  it('keeps candidates in order when any version could match, whatever was asked before', () => {
    const [asda, tesco, lidl] = [{ query: 'payee = Asda' }, { query: 'payee = Tesco' }, { query: 'payee = Lidl' }];
    const possible = createPossibleMatcher([asda, tesco, lidl], NO_NAMES);
    expect(possible([paidTo('Lidl')])).toEqual([lidl]);
    expect(possible([paidTo('Tesco'), paidTo('Asda')])).toEqual([asda, tesco]);
    expect(possible([paidTo('Lidl')])).toEqual([lidl]);
    expect(possible([paidTo('Morrisons')])).toEqual([]);
  });

  it('goes by a transfer’s own payee and the payees of a split', () => {
    const possible = createPossibleMatcher([{ query: 'payee = Savings' }], NO_NAMES);
    expect(possible([{ payee: 'Transfer', originalPayee: 'Savings', memo: '' }])).toHaveLength(1);
    expect(possible([{ payee: 'Shop', memo: '', splits: [{ categoryId: 'food', payee: 'Savings' }] }])).toHaveLength(1);
    expect(possible([{ payee: 'Transfer', memo: '' }])).toHaveLength(0);
  });
});
