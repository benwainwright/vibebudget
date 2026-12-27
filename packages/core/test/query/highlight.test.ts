import { describe, expect, it } from 'vitest';
import { highlightQuery } from '#src/query/complete.ts';
import { highlightStatement } from '#src/query/statement.ts';

const rolesIn = (roles: { role: string }[]) => roles.map(({ role }) => role);

describe('highlighting what can’t be read yet', () => {
  it('marks a value a rule sets as an error until its quotes are closed', () => {
    expect(rolesIn(highlightStatement('set category = "Foo'))).toEqual([
      'keyword',
      'field',
      'operator',
      'error',
    ]);
  });

  it('marks each thing a rule can’t set as an error, not just the first', () => {
    expect(rolesIn(highlightStatement('set colour size'))).toEqual(['keyword', 'error', 'error']);
  });

  it('reads on after two values in a list with no comma between them', () => {
    expect(rolesIn(highlightQuery('payee in [gym shop]')).slice(0, 4)).toEqual([
      'field',
      'operator',
      'bracket',
      'value',
    ]);
  });

  it('marks a value as an error when its list was never opened', () => {
    expect(rolesIn(highlightQuery('payee in gym'))).toEqual(['field', 'operator', 'error']);
  });

  it('marks a comma as an error before a list’s first value', () => {
    expect(rolesIn(highlightQuery('payee in [, gym]')).slice(0, 4)).toEqual([
      'field',
      'operator',
      'bracket',
      'error',
    ]);
  });
});
