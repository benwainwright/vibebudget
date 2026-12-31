import { describe, expect, it } from 'bun:test';
import { areAmountsAlike, arePayeesAlike, canPairByItself, canPairFromAnotherAccount, pairDistance } from '#src/index.ts';

describe('pairing typed-in transactions with the bank’s', () => {
  it('sees payees as alike when one is inside the other, or they share a word', () => {
    expect(arePayeesAlike('Tesco', 'TESCO STORES 2041')).toBe(true);
    expect(arePayeesAlike('Pret A Manger', 'PRET-A-MANGER LONDON')).toBe(true);
    expect(arePayeesAlike('Caffe Nero', 'NERO HOLDINGS')).toBe(true);
    expect(arePayeesAlike('Tesco', 'Sainsbury’s')).toBe(false);

    expect(arePayeesAlike('Waitrose', 'WAITROSEPARTNERS')).toBe(true);
    expect(arePayeesAlike('TFLGOVUK', 'TfL')).toBe(true);

    expect(arePayeesAlike('Big Gym', 'GYM MEMBERSHIPS')).toBe(true);

    expect(arePayeesAlike('The Shop', 'The Card Store')).toBe(false);
    expect(arePayeesAlike('', 'Tesco')).toBe(false);
    expect(arePayeesAlike('ab', 'abc')).toBe(false);
  });

  it('sees amounts as alike within 15% or £1, the same way', () => {
    expect(areAmountsAlike(-1000, -1100)).toBe(true);
    expect(areAmountsAlike(-10_000, -11_500)).toBe(true);
    expect(areAmountsAlike(-10_000, -11_600)).toBe(false);
    expect(areAmountsAlike(-1000, 1000)).toBe(false);

    expect(areAmountsAlike(-40, 40)).toBe(false);
  });

  it('pairs by itself only when it’s surely the same payment', () => {
    const typed = { date: '2026-12-17', amount: -1250, payee: 'Pret', split: false };
    const bank = (fields: Partial<typeof typed>) => ({ date: '2026-12-18', amount: -1250, payee: 'PRET A MANGER', ...fields });
    expect(canPairByItself(typed, bank({}))).toBe(true);
    expect(canPairByItself(typed, bank({ amount: -1400 }))).toBe(true);
    expect(canPairByItself(typed, bank({ amount: -1400, payee: 'Costa' }))).toBe(false);

    expect(canPairByItself(typed, bank({ payee: 'SQ *LONDON' }))).toBe(true);
    expect(canPairByItself(typed, bank({ payee: 'SQ *LONDON', date: '2026-12-20' }))).toBe(true);
    expect(canPairByItself(typed, bank({ payee: 'SQ *LONDON', date: '2026-12-21' }))).toBe(false);
    expect(canPairByItself(typed, bank({ date: '2026-12-27' }))).toBe(true);
    expect(canPairByItself(typed, bank({ date: '2026-12-28' }))).toBe(false);
    expect(canPairByItself(typed, bank({ date: '2026-12-16' }))).toBe(true);
    expect(canPairByItself(typed, bank({ date: '2026-12-15' }))).toBe(false);

    expect(canPairByItself({ ...typed, split: true }, bank({ amount: -1400 }))).toBe(false);
    expect(canPairByItself({ ...typed, split: true }, bank({}))).toBe(true);
  });

  it('pairs with another account’s payment only for the same amount and a payee alike, near in date', () => {
    const typed = { date: '2026-12-17', amount: -879, payee: 'Londis', split: true };
    const bank = (fields: Partial<typeof typed>) => ({ date: '2026-12-17', amount: -879, payee: 'LONDIS STORES', ...fields });
    expect(canPairFromAnotherAccount(typed, bank({}))).toBe(true);
    expect(canPairFromAnotherAccount({ ...typed, split: false }, bank({}))).toBe(true);
    expect(canPairFromAnotherAccount({ ...typed, split: false }, bank({ amount: -880 }))).toBe(false);
    expect(canPairFromAnotherAccount(typed, bank({ payee: 'Costa' }))).toBe(false);
    expect(canPairFromAnotherAccount(typed, bank({ date: '2026-12-28' }))).toBe(false);
  });

  it('puts the likeliest first: payee alike, then nearest amount and date', () => {
    const typed = { date: '2026-12-17', amount: -1250, payee: 'Pret' };
    const options = [
      { date: '2026-12-17', amount: -1250, payee: 'Costa' },
      { date: '2026-12-20', amount: -1300, payee: 'PRET' },
      { date: '2026-12-18', amount: -1300, payee: 'PRET' },
    ];
    const likeliest = (choices: typeof options) =>
      choices.toSorted((first, second) => pairDistance(typed, first) - pairDistance(typed, second));
    expect(likeliest(options)).toEqual<unknown>([options[2], options[1], options[0]]);

    const near = { date: '2026-12-15', amount: -1260, payee: 'PRET' };
    const far = { date: '2026-12-19', amount: -1450, payee: 'PRET' };
    expect(likeliest([far, near])).toEqual([near, far]);
  });
});
