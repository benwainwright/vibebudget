import { isAllAccounts } from './match.ts';
import type { QueryNode } from './nodes.ts';
import { parseQuery } from './parse.ts';
import { requiredClauses } from './required-clauses.ts';

export interface SearchedAccounts {
  isNamed: boolean;
  names: string[];
  isNothingElse: boolean;
}

function isAboutAccounts(node: QueryNode): boolean {
  if ('left' in node) {
    return isAboutAccounts(node.left) || isAboutAccounts(node.right);
  }
  return node.type === 'not' ? isAboutAccounts(node.node) : 'field' in node && node.field === 'account';
}

const accountIn = (clause: QueryNode): string[] =>
  clause.type === 'compare' && clause.field === 'account' && clause.operator === '=' ? [String(clause.value)] : [];

export function searchedAccounts(text: string): SearchedAccounts {
  const parsed = parseQuery(text);
  if (!parsed.ok || parsed.query === null || !isAboutAccounts(parsed.query)) {
    return { isNamed: false, names: [], isNothingElse: false };
  }
  const clauses = requiredClauses(parsed.query);
  const chosen = clauses.flatMap((clause) => accountIn(clause));
  return {
    isNamed: true,
    names: chosen.filter((name) => !isAllAccounts(name)),
    isNothingElse: chosen.length === clauses.length,
  };
}
