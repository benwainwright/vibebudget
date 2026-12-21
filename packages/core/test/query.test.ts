import { describe, expect, it } from 'vitest';
import {
  completeQuery,
  completeStatement,
  formatRuleStatement,
  highlightStatement,
  matchesQueryText,
  parseRuleStatement,
  withOrder,
  highlightQuery,
  matchesQuery,
  operatorsFor,
  parseQuery,
  quoteValue,
  tokenize,
  type QueryNode,
  type Searchable,
} from '../src/query/index.ts';

const names = {
  accounts: new Map([['acc-1', 'Current']]),
  categories: new Map([
    ['groceries', 'Groceries'],
    ['fun', 'Fun'],
  ]),
};

const item = (overrides: Partial<Searchable> = {}): Searchable => ({
  accountId: 'acc-1',
  date: '2026-12-14',
  amount: -2599,
  payee: 'LONDIS 1234',
  memo: 'Card payment',
  note: 'milk',
  tags: ['shop'],
  categoryId: 'groceries',
  ...overrides,
});

const query = (text: string): QueryNode | null => {
  const parsed = parseQuery(text);
  if (!parsed.ok) throw new Error(parsed.error.message);
  return parsed.query;
};
const matches = (text: string, overrides: Partial<Searchable> = {}) => matchesQuery(query(text), item(overrides), names);
const error = (text: string) => {
  const parsed = parseQuery(text);
  return parsed.ok ? null : parsed.error;
};

describe('tokenize', () => {
  it('reads words, strings, operators and brackets, and marks what it can’t read', () => {
    expect(tokenize('(payee!="a \\"b\\"" ! x').map((token) => [token.kind, token.value])).toEqual([
      ['open', '('],
      ['word', 'payee'],
      ['operator', '!='],
      ['string', 'a "b"'],
      ['unknown', '!'],
      ['word', 'x'],
    ]);
    expect(tokenize('"open')[0]).toMatchObject({ kind: 'string', value: 'open', unterminated: true });
    expect(tokenize(' ) ')[0]).toMatchObject({ kind: 'close', start: 1, end: 2 });
  });
});

describe('parseQuery', () => {
  it('reads nothing as no query', () => {
    expect(parseQuery('  ')).toEqual({ ok: true, query: null });
    expect(matchesQuery(null, item(), names)).toBe(true);
  });

  it('binds and tighter than or, takes and as read, and groups with brackets', () => {
    expect(query('a or b c')).toEqual({
      type: 'or',
      left: { type: 'text', value: 'a' },
      right: { type: 'and', left: { type: 'text', value: 'b' }, right: { type: 'text', value: 'c' } },
    });
    expect(query('not (a or "b c") and payee = x')).toEqual({
      type: 'and',
      left: { type: 'not', node: { type: 'or', left: { type: 'text', value: 'a' }, right: { type: 'text', value: 'b c' } } },
      right: { type: 'compare', field: 'payee', operator: '=', value: 'x' },
    });
    // A field name on its own is just text.
    expect(query('memo')).toEqual({ type: 'text', value: 'memo' });
    expect(query('AMOUNT >= £1,200.5')).toEqual({ type: 'compare', field: 'amount', operator: '>=', value: 120050 });
  });

  it('checks values against their field', () => {
    expect(query('amount = 12')).toMatchObject({ value: 1200 });
    expect(query('date < 2026-12-01')).toMatchObject({ value: '2026-12-01' });
    expect(query('day >= 28')).toMatchObject({ value: 28 });
    expect(query('direction = OUT')).toMatchObject({ value: 'out' });
    expect(error('amount > lots')).toEqual({ message: 'Expected an amount for amount, like 12.50', start: 9, end: 13 });
    expect(error('date = 2026-02-30')?.message).toBe('Expected a date for date, like 2026-12-31 or last month');
    expect(error('date = soon')?.message).toBe('Expected a date for date, like 2026-12-31 or last month');
    expect(error('day = 32')?.message).toBe('Expected a day of the month, 1 to 31');
    expect(error('day = x')?.message).toBe('Expected a day of the month, 1 to 31');
    expect(error('direction = up')?.message).toBe('Expected in or out');
    expect(error('amount ~ 3')).toEqual({ message: 'amount can’t use ~', start: 7, end: 8 });
  });

  it('says where a query stops making sense', () => {
    expect(error('payee =')).toEqual({ message: 'Expected a value for payee after =', start: 7, end: 7 });
    expect(error('payee = )')?.message).toBe('Expected a value for payee after =');
    expect(error('payee = "x')?.message).toBe('Expected a closing "');
    expect(error('"x')?.message).toBe('Expected a closing "');
    expect(error('(a')).toEqual({ message: 'Expected )', start: 2, end: 2 });
    expect(error('a)')?.message).toBe('Didn’t expect ) without its (');
    expect(error('a or')?.message).toBe('Expected something to search for');
    expect(error('and')?.message).toBe('Didn’t expect and');
    expect(error('= x')?.message).toBe('Expected a field before =');
    expect(error('!')?.message).toBe('Didn’t expect !');
    expect(error('a !')?.message).toBe('Didn’t expect !');
  });
});

describe('matchesQuery', () => {
  it('matches text fields every way, a negative one only when nothing matches', () => {
    expect(matches('londis')).toBe(true);
    expect(matches('card')).toBe(true);
    expect(matches('tesco')).toBe(false);
    expect(matches('payee = "londis  1234"')).toBe(true);
    expect(matches('payee != "londis 1234"')).toBe(false);
    expect(matches('payee ^ lon')).toBe(true);
    expect(matches('payee ~ 1234')).toBe(true);
    expect(matches('payee !~ 1234')).toBe(false);
    expect(matches('payee ~~ londsi')).toBe(true);
    expect(matches('memo = "card payment"')).toBe(true);
    expect(matches('text ~ card and text !~ tesco')).toBe(true);
    expect(matches('note = milk')).toBe(true);
    expect(matches('note = milk', { note: undefined })).toBe(false);
    expect(matches('tag = shop')).toBe(true);
    expect(matches('tag = shop', { tags: undefined })).toBe(false);
    expect(matches('account = current')).toBe(true);
    expect(matches('account = current', { accountId: 'gone' })).toBe(false);
  });

  it('matches categories by name, split ones included, and none for no category', () => {
    expect(matches('category = groceries')).toBe(true);
    expect(matches('category = none')).toBe(false);
    expect(matches('category != none')).toBe(true);
    expect(matches('category = none', { categoryId: null })).toBe(true);
    expect(matches('category ~ none', { categoryId: null })).toBe(false);
    expect(matches('category = fun', { categoryId: 'split', splits: [{ categoryId: 'fun' }] })).toBe(true);
    expect(matches('category != fun', { categoryId: 'deleted' })).toBe(true);
  });

  it('compares amounts by size, the direction, dates and days', () => {
    expect(matches('amount = 25.99')).toBe(true);
    expect(matches('amount != 25.99')).toBe(false);
    expect(matches('amount > 25')).toBe(true);
    expect(matches('amount >= 26')).toBe(false);
    expect(matches('amount < 26')).toBe(true);
    expect(matches('amount <= 25')).toBe(false);
    expect(matches('direction = out')).toBe(true);
    expect(matches('direction = in', { amount: 100 })).toBe(true);
    expect(matches('direction != in', { amount: 0 })).toBe(true);
    expect(matches('date >= 2026-12-01 and date < 2027-01-01')).toBe(true);
    expect(matches('day = 14')).toBe(true);
    expect(matches('not day = 14 or londis')).toBe(true);
  });
});

describe('highlightQuery', () => {
  it('colours each part by what it is, and marks the error', () => {
    const text = '(payee ~ "x") and not memo tesco amount > lots !';
    expect(highlightQuery(text).map((part) => [text.slice(part.start, part.end), part.role])).toEqual([
      ['(', 'bracket'],
      ['payee', 'field'],
      ['~', 'operator'],
      ['"x"', 'value'],
      [')', 'bracket'],
      ['and', 'keyword'],
      ['not', 'keyword'],
      ['memo', 'text'],
      ['tesco', 'text'],
      ['amount', 'field'],
      ['>', 'operator'],
      ['lots', 'error'],
      ['!', 'error'],
    ]);
    expect(highlightQuery('"open').map((part) => part.role)).toEqual(['error']);
  });
});

describe('completeQuery', () => {
  const at = (text: string, cursor = text.length) => completeQuery(text, cursor);

  it('expects a term to start with, an operator after a field and a value after that', () => {
    expect(at('')).toEqual({ expect: 'term', field: undefined, prefix: '', from: 0, to: 0, open: 0 });
    expect(at('pa')).toEqual({ expect: 'term', field: undefined, prefix: 'pa', from: 0, to: 2, open: 0 });
    expect(at('payee ')).toMatchObject({ expect: 'operator', field: 'payee' });
    expect(at('payee =')).toMatchObject({ expect: 'value', field: 'payee', from: 7 });
    expect(at('payee = "Bee B')).toMatchObject({ expect: 'value', field: 'payee', prefix: 'Bee B', from: 8, to: 14 });
    // In the middle of a word, the whole word is replaced.
    expect(at('payee = tesco', 10)).toMatchObject({ expect: 'value', prefix: 'te', from: 8, to: 13 });
  });

  it('expects and, or or a bracket after a clause, keeping count of brackets', () => {
    expect(at('payee = x ')).toMatchObject({ expect: 'next', field: undefined });
    expect(at('((a) ')).toMatchObject({ expect: 'next', open: 1 });
    expect(at('a) ')).toMatchObject({ expect: 'next', open: 0 });
    expect(at('a and ')).toMatchObject({ expect: 'term' });
    expect(at('not ')).toMatchObject({ expect: 'term' });
    expect(at('"a" ')).toMatchObject({ expect: 'next' });
    expect(at('a ! ')).toMatchObject({ expect: 'next' });
    expect(at('amount > 5 an')).toMatchObject({ expect: 'next', prefix: 'an', from: 11 });
    // A word where an operator goes: the field was just text.
    expect(at('payee te')).toMatchObject({ expect: 'next', field: undefined, prefix: 'te' });
  });
});

describe('helpers', () => {
  it('lists the operators a field can use', () => {
    expect(operatorsFor('payee')).toContain('~~');
    expect(operatorsFor('amount')).toContain('>=');
    expect(operatorsFor('direction')).toEqual(['=', '!=', 'in']);
    expect(operatorsFor('settled')).toEqual(['=', '!=']);
  });

  it('quotes a value only when it needs it', () => {
    expect(quoteValue('Tesco')).toBe('Tesco');
    expect(quoteValue('Bee Barbers')).toBe('"Bee Barbers"');
    expect(quoteValue('and')).toBe('"and"');
    expect(quoteValue('')).toBe('""');
    expect(quoteValue('say "hi"')).toBe('"say \\"hi\\""');
  });
});

describe('lists, order and the newer fields', () => {
  it('matches the tags its payee has, or a split part’s payee has', () => {
    const tagged = {
      ...names,
      payeeTags: new Map([
        ['LONDIS 1234', ['shop']],
        ['Cafe', ['cafe']],
      ]),
    };
    const check = (text: string, overrides: Partial<Searchable> = {}) => matchesQuery(query(text), item(overrides), tagged);
    expect(check('payee.tag = shop')).toBe(true);
    expect(check('payee.tag = cafe')).toBe(false);
    expect(check('payee.tag = cafe', { splits: [{ categoryId: 'fun', payee: 'Cafe' }] })).toBe(true);
    expect(check('payee.tag != shop', { payee: 'Nowhere' })).toBe(true);
    // Without tags to hand, no payee has any.
    expect(matches('payee.tag = shop')).toBe(false);
  });

  const all = { ...names, schedules: new Map([['s1', 'Rent']]) };
  const has = (text: string, overrides: Partial<Searchable> = {}) => matchesQuery(query(text), item(overrides), all);

  it('reads a list after in, where brackets and commas mean nothing elsewhere', () => {
    expect(tokenize('a [b, c] in [x, "y z"]').map((token) => token.kind)).toEqual([
      'word',
      'word',
      'word',
      'word',
      'list-open',
      'word',
      'comma',
      'string',
      'list-close',
    ]);
    expect(query('category in [Fun, groceries]')).toEqual({ type: 'in', field: 'category', values: ['Fun', 'groceries'] });
    expect(has('category in [Fun, groceries]')).toBe(true);
    expect(has('category in [Fun]')).toBe(false);
    expect(has('amount in [1, 25.99]')).toBe(true);
    expect(has('category in [none]', { categoryId: null })).toBe(true);
    expect(error('category in Fun')?.message).toBe('Expected [ to start the list');
    expect(error('category in [Fun Rent]')?.message).toBe('Expected , or ] in the list');
    expect(error('category in [Fun,')?.message).toBe('Expected a value for category after ,');
    expect(error('amount in [lots]')?.message).toBe('Expected an amount for amount, like 12.50');
    expect(error('settled in [yes]')?.message).toBe('settled can’t use in');
  });

  it('matches schedules, months, settled and split, and payees of split parts', () => {
    expect(has('schedule = rent', { recurringId: 's1' })).toBe(true);
    expect(has('schedule = none')).toBe(true);
    expect(has('schedule != none', { recurringId: 's1' })).toBe(true);
    expect(has('schedule ~ old', { recurringId: 'old-id' })).toBe(true);
    expect(has('schedule = rent')).toBe(false);
    expect(matchesQuery(query('schedule = s1'), item({ recurringId: 's1' }), names)).toBe(true);
    expect(has('month = 2026-12 and month > 2026-11')).toBe(true);
    expect(error('month = 2026-13')?.message).toBe('Expected a month for month, like 2026-12 or last month');
    expect(has('settled = yes')).toBe(true);
    expect(has('settled = no', { pending: true })).toBe(true);
    expect(has('settled = true and split = false')).toBe(true);
    expect(error('settled = maybe')?.message).toBe('Expected yes or no for settled');
    const split = { categoryId: 'split', splits: [{ categoryId: 'fun', payee: 'Cinema' }, { categoryId: 'groceries' }] };
    expect(has('split = yes and payee = cinema and category = fun', split)).toBe(true);
    expect(has('cinema', split)).toBe(true);
    expect(has('text ~ cinema', split)).toBe(true);
  });

  it('orders by a column, either way, after the query or on its own', () => {
    expect(parseQuery('payee ~ x order by amount desc')).toMatchObject({ ok: true, order: { field: 'amount', direction: 'desc' } });
    expect(parseQuery('order by Payee')).toEqual({ ok: true, query: null, order: { field: 'payee', direction: 'asc' } });
    // Order on its own is just a word.
    expect(query('order')).toEqual({ type: 'text', value: 'order' });
    expect(error('order by memo')?.message).toBe('Expected date, account, payee, category, amount to order by');
    expect(error('order by')?.message).toBe('Expected date, account, payee, category, amount to order by');
    expect(error('order by date up')?.message).toBe('Didn’t expect up');
    expect(withOrder('payee ~ x order by date', { field: 'amount', direction: 'desc' })).toBe('payee ~ x order by amount desc');
    expect(withOrder('', { field: 'date', direction: 'asc' })).toBe('order by date asc');
    expect(withOrder('payee ~ x  order by date', null)).toBe('payee ~ x');
    expect(matchesQueryText('order by date', item())).toBe(false);
  });

  it('colours lists, order and errors after them', () => {
    const roles = (text: string) => highlightQuery(text).map((part) => `${text.slice(part.start, part.end)}:${part.role}`);
    expect(roles('category in [Fun, "Eating out"] order by date desc x')).toEqual([
      'category:field',
      'in:operator',
      '[:bracket',
      'Fun:value',
      ',:bracket',
      '"Eating out":value',
      ']:bracket',
      'order:keyword',
      'by:keyword',
      'date:field',
      'desc:keyword',
      'x:error',
    ]);
    expect(roles('order by memo up')).toEqual(['order:keyword', 'by:keyword', 'memo:error', 'up:error']);
    expect(roles('order bye')).toEqual(['order:text', 'bye:text']);
    expect(roles('payee = "x')).toEqual(['payee:field', '=:operator', '"x:error']);
    expect(roles('category in ["x')).toEqual(['category:field', 'in:operator', '[:bracket', '"x:error']);
    expect(roles('x ! "y')).toEqual(['x:text', '!:error', '"y:error']);
    expect(roles('= )')).toEqual(['=:error', '):bracket']);
    expect(roles('x in [a]')).toEqual(['x:text', 'in:text', '[:error', 'a:text', ']:bracket']);
  });

  it('suggests what goes in a list, and order by', () => {
    const at = (text: string) => completeQuery(text, text.length);
    expect(at('category in ')).toMatchObject({ expect: 'list' });
    expect(at('category in [')).toMatchObject({ expect: 'value', field: 'category', inList: true });
    expect(at('category in [Fu')).toMatchObject({ expect: 'value', field: 'category', inList: true, prefix: 'Fu' });
    expect(at('category in [Fun')).toMatchObject({ expect: 'value', prefix: 'Fun' });
    expect(at('category in [Fun ')).toMatchObject({ expect: 'list-next' });
    expect(at('category in [Fun, ')).toMatchObject({ expect: 'value', inList: true });
    expect(at('category in [Fun] ')).toMatchObject({ expect: 'next' });
    expect(at('payee ~ x order ')).toMatchObject({ expect: 'by' });
    expect(at('order by ')).toMatchObject({ expect: 'order-field' });
    expect(at('order by date ')).toMatchObject({ expect: 'direction' });
    expect(at('order by date desc ')).toMatchObject({ expect: 'end' });
  });
});

describe('rule statements', () => {
  const read = (text: string) => {
    const parsed = parseRuleStatement(text);
    return parsed.ok ? parsed.statement : parsed.error.message;
  };

  it('reads what a rule sets, and the query for what it applies to', () => {
    expect(read('set category = Groceries and payee = "Tesco Express" where payee ~ tesco')).toEqual({
      set: { category: 'Groceries', payee: 'Tesco Express' },
      where: 'payee ~ tesco',
    });
    expect(read('SET transfer = Savings WHERE payee = atm')).toEqual({ set: { transfer: 'Savings' }, where: 'payee = atm' });
    expect(read('set memo = "Film night" where cinema')).toEqual({ set: { memo: 'Film night' }, where: 'cinema' });
    expect(read('set memo = "" where cinema')).toEqual({ set: { memo: '' }, where: 'cinema' });
    expect(read('')).toBe('Start with what the rule does, like set category = Groceries where payee ~ tesco');
    expect(read('set')).toBe('Expected category, payee, memo or transfer to set');
    expect(read('set colour = red')).toBe('Expected category, payee, memo or transfer to set');
    expect(read('set payee = a and payee = b where x')).toBe('payee is set twice');
    expect(read('set payee a')).toBe('Expected = after payee');
    expect(read('set payee = ')).toBe('Expected a value for payee');
    expect(read('set payee = "a')).toBe('Expected a value for payee');
    expect(read('set payee = a b')).toBe('Expected and, or where and the transactions it applies to');
    expect(read('set category = a and transfer = b where x')).toBe('Set a category or a transfer, not both');
    expect(read('set payee = a where')).toBe('Expected the transactions it applies to after where');
    expect(read('set payee = a where x order by date')).toBe('A rule can’t order what it matches');
    const broken = parseRuleStatement('set payee = a where amount > lots');
    expect(broken).toMatchObject({ ok: false, error: { message: 'Expected an amount for amount, like 12.50', start: 29, end: 33 } });
  });

  it('writes one out, quoting what needs it', () => {
    expect(formatRuleStatement({ set: { payee: 'Bee', category: 'Eating out' }, where: 'payee ~ bee' })).toBe(
      'set category = "Eating out" and payee = Bee where payee ~ bee',
    );
    expect(formatRuleStatement({ set: { memo: '' }, where: 'x' })).toBe('set memo = "" where x');
  });

  it('colours what it sets, then the query', () => {
    const roles = (text: string) => highlightStatement(text).map((part) => `${text.slice(part.start, part.end)}:${part.role}`);
    expect(roles('set category = Fun and payee = "x" where payee ~ y')).toEqual([
      'set:keyword',
      'category:field',
      '=:operator',
      'Fun:value',
      'and:keyword',
      'payee:field',
      '=:operator',
      '"x":value',
      'where:keyword',
      'payee:field',
      '~:operator',
      'y:value',
    ]);
    expect(roles('set colour ~ "x')).toEqual(['set:keyword', 'colour:error', '~:error', '"x:error']);
  });

  it('suggests what it sets, then what the query needs', () => {
    const at = (text: string) => completeStatement(text, text.length);
    expect(at('')).toMatchObject({ expect: 'set' });
    expect(at('se')).toMatchObject({ expect: 'set', prefix: 'se' });
    expect(at('set ')).toMatchObject({ expect: 'assign' });
    expect(at('set category ')).toMatchObject({ expect: 'equals' });
    expect(at('set category = ')).toMatchObject({ expect: 'assigned', field: 'category' });
    expect(at('set category = Fu')).toMatchObject({ expect: 'assigned', field: 'category', prefix: 'Fu', from: 15 });
    expect(at('set category = Fun ')).toMatchObject({ expect: 'assign-next' });
    expect(at('set category = Fun and ')).toMatchObject({ expect: 'assign' });
    expect(at('set category = Fun where')).toMatchObject({ expect: 'assign-next', prefix: 'where' });
    expect(at('set category = Fun where pay')).toMatchObject({ expect: 'term', prefix: 'pay', from: 25, to: 28 });
  });
});
