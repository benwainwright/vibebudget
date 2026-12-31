import { describe, expect, it } from 'bun:test';
import { completeStatement, formatRuleStatement, highlightStatement, isSetStatement, parseRuleStatement } from '#src/query/statement.ts';

const read = (text: string) => {
  const parsed = parseRuleStatement(text);
  return parsed.ok ? parsed.statement : parsed.error.message;
};

const at = (text: string) => completeStatement(text, text.length);

const roles = (text: string) => highlightStatement(text).map((part) => `${text.slice(part.start, part.end)}:${part.role}`);

describe('rule statements', () => {
  it('reads what a rule sets, and the query for what it applies to', () => {
    expect(read('set category = Groceries and payee = "Tesco Express" where payee ~ tesco')).toEqual({
      set: { category: 'Groceries', payee: 'Tesco Express' },
      where: 'payee ~ tesco',
    });
    expect(read('SET transfer = Savings WHERE payee = atm')).toEqual({ set: { transfer: 'Savings' }, where: 'payee = atm' });
    expect(read('set memo = "Film night" where cinema')).toEqual({ set: { memo: 'Film night' }, where: 'cinema' });
    expect(read('set memo = "" where cinema')).toEqual({ set: { memo: '' }, where: 'cinema' });
    expect(read('')).toBe('Start with what the rule does, like set category = Groceries where payee ~~ tesco');
    expect(read('set')).toBe('Expected category, payee, memo or transfer to set');
    expect(read('set colour = red')).toBe('Expected category, payee, memo or transfer to set');
    expect(read('set payee = a and payee = b where x')).toBe('payee is set twice');
    expect(read('set payee a')).toBe('Expected = after payee');
    expect(read('set payee = ')).toBe('Expected a value for payee');
    expect(read('set payee = "a')).toBe('Expected a value for payee');
    expect(read('set payee = a b')).toBe('Expected and, or where and the transactions it applies to');
    expect(read('set category = a and transfer = b where x')).toBe('Set a category or a transfer, not both');
    expect(read('set payee = a where')).toBe('Expected the transactions it applies to after where');
    expect(read('set payee = a where x order by date')).toBe('Only a search can use order by');
    const broken = parseRuleStatement('set payee = a where amount > lots');
    expect(broken).toMatchObject({ ok: false, error: { message: 'Expected an amount for amount, like 12.50', start: 29, end: 33 } });
  });

  it('is told from a search by starting with set, unquoted', () => {
    expect(['set', ' SET payee = a where b'].map((text) => isSetStatement(text))).toEqual([true, true]);
    expect(['', 'settled = no', '"set" menu', 'payee = set'].map((text) => isSetStatement(text))).toEqual([false, false, false, false]);
  });

  it('writes one out, quoting what needs it', () => {
    expect(formatRuleStatement({ set: { payee: 'Bee', category: 'Eating out' }, where: 'payee ~ bee' })).toBe(
      'set category = "Eating out" and payee = Bee where payee ~ bee',
    );
    expect(formatRuleStatement({ set: { memo: '' }, where: 'x' })).toBe('set memo = "" where x');
  });

  it('colours what it sets, then the query', () => {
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
    expect(at('')).toMatchObject({ expect: 'set' });
    expect(at('se')).toMatchObject({ expect: 'set', prefix: 'se' });
    expect(at('set ')).toMatchObject({ expect: 'assign' });
    expect(at('set category ')).toMatchObject({ expect: 'equals' });
    expect(at('set category = ')).toMatchObject({ expect: 'assigned', field: 'category' });
    expect(at('set colour = ')).not.toHaveProperty('field');
    expect(at('set category = Fu')).toMatchObject({ expect: 'assigned', field: 'category', prefix: 'Fu', from: 15 });
    expect(at('set category = Fun ')).toMatchObject({ expect: 'assign-next' });
    expect(at('set category = Fun and ')).toMatchObject({ expect: 'assign' });
    expect(at('set category = Fun where')).toMatchObject({ expect: 'assign-next', prefix: 'where' });
    expect(at('set category = Fun where pay')).toMatchObject({ expect: 'term', prefix: 'pay', from: 25, to: 28 });
  });
});

describe('rule statements that go wrong', () => {
  it('refuses a field in quotes, and one with nothing after it', () => {
    expect(read('set "payee" = a where x')).toBe('Expected category, payee, memo or transfer to set');
    expect(read('set payee')).toBe('Expected = after payee');
  });

  it('points at the order that can’t be there, not at something named order', () => {
    expect(parseRuleStatement('set payee = order where x order by date')).toMatchObject({ ok: false, error: { start: 26, end: 31 } });
  });

  it('marks a field that’s set twice where it’s set again', () => {
    expect(roles('set payee = a and payee = b where x')).toEqual([
      'set:keyword',
      'payee:field',
      '=:operator',
      'a:value',
      'and:keyword',
      'payee:error',
      '=:operator',
      'b:value',
      'where:keyword',
      'x:text',
    ]);
  });

  it('starts the query at the where that comes after something is set, not before or as its value', () => {
    expect(roles('where payee ~ y')).toEqual(['where:error', 'payee:field', '~:error', 'y:value']);
    expect(roles('set payee = where where where').slice(3)).toEqual(['where:keyword', 'where:keyword', 'where:text']);
  });

  it('suggests values for a field only when it’s being set', () => {
    expect(at('set category = payee and ')).toEqual({ expect: 'assign', prefix: '', from: 25, to: 25, open: 0 });
  });
});
