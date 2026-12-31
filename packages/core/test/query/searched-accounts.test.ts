import { describe, expect, it } from 'bun:test';
import { buildSearchedAccounts } from '#src/query/searched-accounts.ts';

describe('searchedAccounts', () => {
  it.each(['', 'payee = Cafe', 'account', 'account =', 'payee is empty'])('finds no account in “%s”', (text) => {
    expect(buildSearchedAccounts(text)).toEqual({ isNamed: false, names: [], isNothingElse: false });
  });

  it.each([
    { text: 'account = all', names: [], isNothingElse: true },
    { text: 'ACCOUNT = All order by amount', names: [], isNothingElse: true },
    { text: 'account = Bills', names: ['Bills'], isNothingElse: true },
    { text: 'payee = Cafe and (account = Bills and amount > 5)', names: ['Bills'], isNothingElse: false },
    { text: 'account = Bills and account = Fun', names: ['Bills', 'Fun'], isNothingElse: true },
    { text: 'account = Bills or payee = Cafe', names: [], isNothingElse: false },
    { text: 'payee = Cafe or account = Bills', names: [], isNothingElse: false },
    { text: 'not account = Bills', names: [], isNothingElse: false },
    { text: 'account != Bills', names: [], isNothingElse: false },
    { text: 'account in [Bills, Fun]', names: [], isNothingElse: false },
  ])('reads “$text”', ({ text, names, isNothingElse }) => {
    expect(buildSearchedAccounts(text)).toEqual<unknown>({ isNamed: true, names, isNothingElse });
  });
});
