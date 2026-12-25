import { recognises, type Matchable, type RecurringTransaction, type Rule } from './matching.ts';
import { matchesQueryText, NO_NAMES, type QueryNames } from './query/index.ts';
import { SPLIT_CATEGORY_ID } from './types.ts';

export type ScheduleOutcome = 'sets-category' | 'links-only' | 'earlier-schedule';

export type RuleOutcome = 'disabled' | 'no-category' | 'sets-category' | 'schedule-first' | 'earlier-rule' | 'same-account';

export interface ScheduleStep {
  id: string;
  name: string;
  categoryId: string | null;
  outcome: ScheduleOutcome;
}

export interface RuleStep {
  id: string;
  name: string;
  categoryId: string | null;
  transferAccountId: string | null;
  payee: string | null;
  renamed: boolean;
  outcome: RuleOutcome;
}

export type CategorySource = 'schedule' | 'rule' | 'payee' | 'hand' | 'split' | 'none' | 'other';

export interface CategoryExplanation {
  categoryId: string | null;
  otherLinkedSchedule: string | null;
  schedules: ScheduleStep[];
  rules: RuleStep[];
  payeeCategoryId: string | null;
  automaticCategoryId: string | null;
  source: CategorySource;
}

export interface Explainable extends Matchable {
  categoryId: string | null;
  categoryByHand: boolean;
  recurringId: string | null;
}

function scheduleSteps(matching: readonly RecurringTransaction[]): ScheduleStep[] {
  return matching.map(({ id, name, categoryId }, index) => ({
    id,
    name,
    categoryId,
    outcome: index > 0 ? 'earlier-schedule' : categoryId ? 'sets-category' : 'links-only',
  }));
}

const ruleDetails = ({ id, name, categoryId, transferAccountId, payee }: Rule) => ({ id, name, categoryId, transferAccountId, payee });

const couldSetCategory = (rule: Rule, transaction: Explainable): boolean =>
  rule.enabled && rule.categoryId !== null && rule.transferAccountId !== transaction.accountId;

function ruleOutcome(rule: Rule, transaction: Explainable, scheduleCategory: string | null, setter: Rule | undefined): RuleOutcome {
  if (!rule.enabled) return 'disabled';
  if (rule.categoryId === null) return 'no-category';
  if (rule.transferAccountId === transaction.accountId) return 'same-account';
  if (scheduleCategory) return 'schedule-first';
  return rule === setter ? 'sets-category' : 'earlier-rule';
}

function sourceOf(
  { categoryId, categoryByHand }: Explainable,
  automaticCategoryId: string | null,
  automaticSource: 'schedule' | 'rule',
  payeeCategoryId: string | null,
): CategorySource {
  if (categoryId === null) return 'none';
  if (categoryId === SPLIT_CATEGORY_ID) return 'split';
  if (categoryByHand) return 'hand';
  if (categoryId === automaticCategoryId) return automaticSource;
  return automaticCategoryId === null && categoryId === payeeCategoryId ? 'payee' : 'other';
}

export function explainCategory(
  transaction: Explainable,
  rules: readonly Rule[],
  recurring: readonly RecurringTransaction[],
  payeeCategoryId: string | null,
  names: QueryNames = NO_NAMES,
): CategoryExplanation {
  const matchingSchedules = recurring.filter((schedule) => recognises(schedule, transaction, names));
  const first = matchingSchedules[0];
  const scheduleCategory = first?.categoryId ?? null;
  const matchingRules = rules.filter((rule) => matchesQueryText(rule.query, transaction, names));
  const renamer = matchingRules.find((rule) => rule.enabled && rule.payee !== null);
  const setter = scheduleCategory ? undefined : matchingRules.find((rule) => couldSetCategory(rule, transaction));
  const automaticCategoryId = scheduleCategory ?? setter?.categoryId ?? null;
  const linked = recurring.find((schedule) => schedule.id === transaction.recurringId);
  return {
    categoryId: transaction.categoryId,
    otherLinkedSchedule: linked === undefined || linked === first ? null : linked.name,
    schedules: scheduleSteps(matchingSchedules),
    rules: matchingRules.map((rule) => ({
      ...ruleDetails(rule),
      renamed: rule === renamer,
      outcome: ruleOutcome(rule, transaction, scheduleCategory, setter),
    })),
    payeeCategoryId,
    automaticCategoryId,
    source: sourceOf(transaction, automaticCategoryId, scheduleCategory ? 'schedule' : 'rule', payeeCategoryId),
  };
}
