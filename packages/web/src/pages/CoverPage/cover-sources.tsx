import {
  type BudgetCategoryLine,
  type BudgetGroupLine,
  type BudgetMonth,
  type Dashboard,
  INCOME_CATEGORY_ID,
  type Minor,
} from '@budget/core';
import { billRisk } from '../../budget/bill-risk.ts';
import type { CategoryChoice } from '../../components/CategoryChoices/CategoryChoices.tsx';
import { RiskNote } from '../../components/RiskNote/RiskNote.tsx';

const RANKS = { sameGroup: 0, others: 1, atRisk: 2 };

interface CoverSourcesInput {
  readonly budget: BudgetMonth;
  readonly group: BudgetGroupLine;
  readonly line: BudgetCategoryLine;
  readonly known: Dashboard | undefined;
  readonly taking: Minor;
}

export function coverSources({ budget, group: ownGroup, line, known, taking }: CoverSourcesInput): CategoryChoice[] {
  const dueIn = new Map(known?.billsDue.map((due) => [due.categoryId, due]));
  const choice = (source: Pick<CategoryChoice, 'id' | 'name' | 'group' | 'available'>): CategoryChoice => {
    const risk = billRisk({ available: source.available, taking, due: dueIn.get(source.id) });
    return { ...source, note: risk && <RiskNote risk={risk} />, warn: Boolean(risk?.atRisk) };
  };
  const unassigned = choice({ id: INCOME_CATEGORY_ID, name: 'Ready to Assign', group: 'Unassigned', available: budget.readyToAssign });
  const groups = budget.groups.map((group) => {
    const choices = group.categories
      .filter((candidate) => candidate.id !== line.id && candidate.available > 0)
      .map(({ id, name, available }) => choice({ id, name, group: group.name, available }));
    const usualRank = choices.some((source) => source.warn) ? RANKS.atRisk : RANKS.others;
    return { rank: group === ownGroup ? RANKS.sameGroup : usualRank, choices };
  });
  return [{ rank: RANKS.others, choices: budget.readyToAssign > 0 ? [unassigned] : [] }, ...groups]
    .toSorted((first, second) => first.rank - second.rank)
    .flatMap(({ choices }) => choices);
}
