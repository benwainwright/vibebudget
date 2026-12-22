import { describe, expect, it } from 'vitest';
import { amountsAlike, canPairByItself, pairDistance, payeesAlike } from '../src/index.ts';

describe('pairing typed-in transactions with the bank’s', () => {
  it('sees payees as alike when one is inside the other, or they share a word', () => {
    expect(payeesAlike('Tesco', 'TESCO STORES 2041')).toBe(true);
    expect(payeesAlike('Pret A Manger', 'PRET-A-MANGER LONDON')).toBe(true);
    expect(payeesAlike('Caffe Nero', 'NERO HOLDINGS')).toBe(true);
    expect(payeesAlike('Tesco', 'Sainsbury’s')).toBe(false);
    // Run together, they share no word, but one still starts the other.
    expect(payeesAlike('Waitrose', 'WAITROSEPARTNERS')).toBe(true);
    expect(payeesAlike('TFLGOVUK', 'TfL')).toBe(true);
    // A word of three letters is enough.
    expect(payeesAlike('Big Gym', 'GYM MEMBERSHIPS')).toBe(true);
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
    // Even when they're near: 40p out is never 40p in.
    expect(amountsAlike(-40, 40)).toBe(false);
  });

  it('pairs by itself only when it’s surely the same payment', () => {
    const typed = { date: '2026-12-17', amount: -1250, payee: 'Pret', split: false };
    const bank = (fields: Partial<typeof typed>) => ({ date: '2026-12-18', amount: -1250, payee: 'PRET A MANGER', ...fields });
    expect(canPairByItself(typed, bank({}))).toBe(true);
    expect(canPairByItself(typed, bank({ amount: -1400 }))).toBe(true);
    expect(canPairByItself(typed, bank({ amount: -1400, payee: 'Costa' }))).toBe(false);
    // The same amount with a payee that looks different, only within a few days.
    expect(canPairByItself(typed, bank({ payee: 'SQ *LONDON' }))).toBe(true);
    expect(canPairByItself(typed, bank({ payee: 'SQ *LONDON', date: '2026-12-20' }))).toBe(true);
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
    const likeliest = (choices: typeof options) => [...choices].sort((a, b) => pairDistance(typed, a) - pairDistance(typed, b));
    expect(likeliest(options)).toEqual([options[2], options[1], options[0]]);
    // The same days away, before or after, the nearer amount comes first.
    const near = { date: '2026-12-15', amount: -1260, payee: 'PRET' };
    const far = { date: '2026-12-19', amount: -1450, payee: 'PRET' };
    expect(likeliest([far, near])).toEqual([near, far]);
  });
});
