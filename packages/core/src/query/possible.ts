import { getValue } from '#src/lookup.ts';
import type { QueryField } from './language.ts';
import { isClauseMatch, parseOnce, listPayees, type PayeeAndMemo, type QueryClause, type QueryNames } from './match.ts';
import type { QueryNode } from './parse.ts';

type Verdict = 'yes' | 'no' | 'depends';

const OPPOSITE: Record<Verdict, Verdict> = { yes: 'no', no: 'yes', depends: 'depends' };

const PAYEE_AND_MEMO_FIELDS: ReadonlySet<QueryField> = new Set(['payee', 'memo', 'text', 'payee.tag']);

const isOnPayeeOrMemo = (clause: QueryClause): boolean => clause.type === 'text' || PAYEE_AND_MEMO_FIELDS.has(clause.field);

const UNKNOWN = { accountId: '', date: '', amount: 0 };

interface VerdictInput {
  query: QueryNode;
  item: PayeeAndMemo;
  names: QueryNames;
}

function combineVerdicts({ sides, deciding }: { sides: readonly Verdict[]; deciding: 'yes' | 'no' }): Verdict {
  if (sides.includes(deciding)) {
    return deciding;
  }
  return sides.includes('depends') ? 'depends' : getValue(OPPOSITE, deciding);
}

function judgeByPayeeAndMemo({ query, item, names }: VerdictInput): Verdict {
  if ('left' in query) {
    const sides = [query.left, query.right].map((side) => judgeByPayeeAndMemo({ query: side, item, names }));
    return combineVerdicts({ sides, deciding: query.type === 'or' ? 'yes' : 'no' });
  }
  if (query.type === 'not') {
    return getValue(OPPOSITE, judgeByPayeeAndMemo({ query: query.node, item, names }));
  }
  if (!isOnPayeeOrMemo(query)) {
    return 'depends';
  }
  return isClauseMatch({ clause: query, item: { ...UNKNOWN, ...item }, names }) ? 'yes' : 'no';
}

function isPossible({ text, item, names }: { text: string; item: PayeeAndMemo; names: QueryNames }): boolean {
  const query = parseOnce(text);
  return query !== null && judgeByPayeeAndMemo({ query, item, names }) !== 'no';
}

export type PossibleMatches<Value> = (versions: readonly PayeeAndMemo[]) => readonly Value[];

export function createPossibleMatcher<Value extends { query: string }>(
  candidates: readonly Value[],
  names: QueryNames,
): PossibleMatches<Value> {
  const known = new Map<string, readonly Value[]>();
  return (versions) => {
    const key = JSON.stringify(versions.map((item) => [listPayees(item), item.memo]));
    const possible = known.get(key) ?? candidates.filter(({ query }) => versions.some((item) => isPossible({ text: query, item, names })));
    known.set(key, possible);
    return possible;
  };
}
