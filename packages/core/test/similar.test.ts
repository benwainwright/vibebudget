import { describe, expect, it } from 'bun:test';
import { pairKey, normaliseForSimilarity, listSimilarPayees } from '#src/similar.ts';

const payees = (...names: (string | [string, number])[]) =>
  names.map((name) => (typeof name === 'string' ? { name, count: 1 } : { name: name[0], count: name[1] }));
const names = (groups: { name: string }[][]) => groups.map((group) => group.map((payee) => payee.name));

describe('similarityKey', () => {
  it('keeps what tells a payee apart', () => {
    expect(normaliseForSimilarity('SQ *FOX & HOUND LTD 4471')).toBe('foxhound');
    expect(normaliseForSimilarity('Fox and Hound')).toBe('foxhound');
    expect(normaliseForSimilarity('SumUp *Joe’s Coffee')).toBe('joescoffee');
    expect(normaliseForSimilarity('TESCO STORES 3321 LONDON GB')).toBe('tesco');
    expect(normaliseForSimilarity('Amazon.co.uk*AB12CD')).toBe('amazon');
    expect(normaliseForSimilarity('1234')).toBe('');
  });
});

describe('similarPayees', () => {
  it('groups names for one payee, most used first, and the busiest groups first', () => {
    const found = listSimilarPayees(
      payees(
        ['Tesco', 5],
        'TESCO STORES 3321',
        ['Tesco Express', 2],
        'Sainsburys',
        ['SQ *FOX & HOUND', 3],
        ['Fox and Hound', 3],
        'Starbuks',
        'Starbucks',
        'Pret',
        'Prez',
        'Costa',
        'Boots',
        '1234',
        '5678',
      ),
      new Set(),
    );
    expect(names(found)).toEqual([
      ['Tesco', 'Tesco Express', 'TESCO STORES 3321'],
      ['Fox and Hound', 'SQ *FOX & HOUND'],
      ['Starbucks', 'Starbuks'],
    ]);
  });

  it('breaks ties between groups by name', () => {
    const shops = payees('Zara', 'ZARA UK', 'Argos', 'ARGOS LTD');
    const all = listSimilarPayees(shops, new Set());
    expect(names(all)).toEqual([
      ['Argos', 'ARGOS LTD'],
      ['Zara', 'ZARA UK'],
    ]);
  });

  it('leaves apart those said not to be the same', () => {
    const notSame = new Set([pairKey('Starbucks', 'Starbuks'), pairKey('Tesco', 'Tesco Express')]);
    const shops = payees('Starbuks', 'Starbucks', 'Tesco', 'Tesco Express');
    expect(names(listSimilarPayees(shops, notSame))).toEqual([]);
    expect(pairKey('b', 'a')).toBe(pairKey('a', 'b'));
  });
});

const grouped = (...shops: string[]) => names(listSimilarPayees(payees(...shops), new Set()));

describe('names that only look alike', () => {
  it('leaves out letters on their own', () => {
    expect(normaliseForSimilarity('Marks & Spencer M')).toBe('marksspencer');
  });

  it('stay apart when one has much more to it, whichever comes first', () => {
    expect(grouped('Boots', 'New Boots')).toEqual([]);
    expect(grouped('Starbucks', 'Starbuks')).toEqual([['Starbucks', 'Starbuks']]);
    expect(grouped('Starbuks', 'Starbucks')).toEqual([['Starbucks', 'Starbuks']]);
    expect(grouped('Tesco Express', 'Tesco')).toEqual([['Tesco', 'Tesco Express']]);
  });

  it('group from four letters, not three', () => {
    expect(grouped('Aldi', 'Aldinio')).toEqual([['Aldi', 'Aldinio']]);
    expect(grouped('Bee', 'Beehive')).toEqual([]);
  });

  it('are remembered in the same order whichever way round they’re given', () => {
    expect([pairKey('b', 'a'), pairKey('a', 'b')]).toEqual(['["a","b"]', '["a","b"]']);
  });
});
