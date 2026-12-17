import { describe, expect, it } from 'vitest';
import { amountsAlike, canPairByItself, pairDistance, payeesAlike } from '../src/index.ts';

describe('pairing typed-in transactions with the bank’s', () => {
  it('sees payees as alike when one is inside the other, or they share a word', () => {
    expect(payeesAlike('Tesco', 'TESCO STORES 2041')).toBe(true);
    expect(payeesAlike('Pret A Manger', 'PRET-A-MANGER LONDON')).toBe(true);
    expect(payeesAlike('Caffe Nero', 'NERO HOLDINGS')).toBe(true);
    expect(payeesAlike('Tesco', 'Sainsbury’s')).toBe(false);
    // Filler words and scraps don't count.
    expect(payeesAlike('The Shop', 'The Card Store')).toBe(false);
    expect(payeesAlike('', 'Tesco')).toBe(false);
    expect(payeesAlike('ab', 'abc')).toBe(false);
  });

  it('sees amounts as alike within 15% or £1, the same way', () => {
    expect(amountsAlike(-1000, -1100)).toBe(true);
    expect(amountsAlike(-10000, -11500)).toBe(true);
    expect(amountsAlike(-10000, -11600)).toBe(false);
    expect(amountsAlike(-1000, 1000)).toBe(false);
  });

  it('pairs by itself only when it’s surely the same payment', () => {
    const typed = { date: '2026-12-17', amount: -1250, payee: 'Pret', split: false };
    const bank = (fields: Partial<typeof typed>) => ({ date: '2026-12-18', amount: -1250, payee: 'PRET A MANGER', ...fields });
    expect(canPairByItself(typed, bank({}))).toBe(true);
    expect(canPairByItself(typed, bank({ amount: -1400 }))).toBe(true);
    expect(canPairByItself(typed, bank({ amount: -1400, payee: 'Costa' }))).toBe(false);
    // The same amount with a payee that looks different, only within a few days.
    expect(canPairByItself(typed, bank({ payee: 'SQ *LONDON' }))).toBe(true);
    expect(canPairByItself(typed, bank({ payee: 'SQ *LONDON', date: '2026-12-21' }))).toBe(false);
    expect(canPairByItself(typed, bank({ date: '2026-12-27' }))).toBe(true);
    expect(canPairByItself(typed, bank({ date: '2026-12-28' }))).toBe(false);
    expect(canPairByItself(typed, bank({ date: '2026-12-16' }))).toBe(true);
    expect(canPairByItself(typed, bank({ date: '2026-12-15' }))).toBe(false);
    // A split's parts must still add up.
    expect(canPairByItself({ ...typed, split: true }, bank({ amount: -1400 }))).toBe(false);
    expect(canPairByItself({ ...typed, split: true }, bank({}))).toBe(true);
  });

  it('puts the likeliest first: payee alike, then nearest amount and date', () => {
    const typed = { date: '2026-12-17', amount: -1250, payee: 'Pret' };
    const options = [
      { date: '2026-12-17', amount: -1250, payee: 'Costa' },
      { date: '2026-12-20', amount: -1300, payee: 'PRET' },
      { date: '2026-12-18', amount: -1300, payee: 'PRET' },
    ];
    expect([...options].sort((a, b) => pairDistance(typed, a) - pairDistance(typed, b))).toEqual([options[2], options[1], options[0]]);
  });
});
