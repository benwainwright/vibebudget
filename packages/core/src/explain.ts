import { hasText } from '#src/text.ts';
import { isRecognised, type Matchable, type RecurringTransaction, type Rule } from './matching.ts';
import { isQueryTextMatch, NO_NAMES, type QueryNames } from './query/match.ts';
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

function scheduleOutcome(index: number, categoryId: string | null): ScheduleOutcome {
  if (index > 0) {
    return 'earlier-schedule';
  }
  return hasText(categoryId) ? 'sets-category' : 'links-only';
}

function scheduleSteps(matching: readonly RecurringTransaction[]): ScheduleStep[] {
  return matching.map(({ id, name, categoryId }, index) => ({
    id,
    name,
    categoryId,
    outcome: scheduleOutcome(index, categoryId),
  }));
}

const ruleDetails = ({ id, name, categoryId, transferAccountId, payee }: Rule) => ({ id, name, categoryId, transferAccountId, payee });

const canSetCategory = (rule: Rule, transaction: Explainable): boolean =>
  rule.enabled && rule.categoryId !== null && rule.transferAccountId !== transaction.accountId;

interface RuleOutcomeInput {
  rule: Rule;
  transaction: Explainable;
  scheduleCategory: string | null;
  setter: Rule | undefined;
}

function ruleOutcome({ rule, transaction, scheduleCategory, setter }: RuleOutcomeInput): RuleOutcome {
  if (!rule.enabled) {
    return 'disabled';
  }
  if (rule.categoryId === null) {
    return 'no-category';
  }
  if (rule.transferAccountId === transaction.accountId) {
    return 'same-account';
  }
  if (hasText(scheduleCategory)) {
    return 'schedule-first';
  }
  return rule === setter ? 'sets-category' : 'earlier-rule';
}

interface RuleStepsInput {
  matchingRules: readonly Rule[];
  transaction: Explainable;
  scheduleCategory: string | null;
  setter: Rule | undefined;
}

function ruleSteps({ matchingRules, transaction, scheduleCategory, setter }: RuleStepsInput): RuleStep[] {
  const renamer = matchingRules.find((rule) => rule.enabled && rule.payee !== null);
  return matchingRules.map((rule) => ({
    ...ruleDetails(rule),
    renamed: rule === renamer,
    outcome: ruleOutcome({ rule, transaction, scheduleCategory, setter }),
  }));
}

interface NameOfOtherLinkedInput {
  recurring: readonly RecurringTransaction[];
  recurringId: string | null;
  first: RecurringTransaction | undefined;
}

function nameOfOtherLinked({ recurring, recurringId, first }: NameOfOtherLinkedInput): string | null {
  const linked = recurring.find((schedule) => schedule.id === recurringId);
  return linked === undefined || linked === first ? null : linked.name;
}

interface SourceOfInput {
  explainable: Explainable;
  automaticCategoryId: string | null;
  automaticSource: 'schedule' | 'rule';
  payeeCategoryId: string | null;
}

function sourceOf({
  explainable: { categoryId, categoryByHand },
  automaticCategoryId,
  automaticSource,
  payeeCategoryId,
}: SourceOfInput): CategorySource {
  if (categoryId === null) {
    return 'none';
  }
  if (categoryId === SPLIT_CATEGORY_ID) {
    return 'split';
  }
  if (categoryByHand) {
    return 'hand';
  }
  if (categoryId === automaticCategoryId) {
    return automaticSource;
  }

  return automaticCategoryId === null && categoryId === payeeCategoryId ? 'payee' : 'other';
}

interface ExplainCategoryInput {
  transaction: Explainable;
  rules: readonly Rule[];
  recurring: readonly RecurringTransaction[];
  payeeCategoryId: string | null;
  names?: QueryNames;
}

export function explainCategory({
  transaction,
  rules,
  recurring,
  payeeCategoryId,
  names = NO_NAMES,
}: ExplainCategoryInput): CategoryExplanation {
  const matchingSchedules = recurring.filter((schedule) => isRecognised({ schedule, transaction, names }));
  const first = matchingSchedules[0];
  const scheduleCategory = first?.categoryId ?? null;
  const matchingRules = rules.filter((rule) => isQueryTextMatch({ text: rule.query, item: transaction, names }));
  const setter = hasText(scheduleCategory) ? undefined : matchingRules.find((rule) => canSetCategory(rule, transaction));
  const automaticCategoryId = scheduleCategory ?? setter?.categoryId ?? null;
  return {
    categoryId: transaction.categoryId,
    otherLinkedSchedule: nameOfOtherLinked({ recurring, recurringId: transaction.recurringId, first }),
    schedules: scheduleSteps(matchingSchedules),
    rules: ruleSteps({ matchingRules, transaction, scheduleCategory, setter }),
    payeeCategoryId,
    automaticCategoryId,
    source: sourceOf({
      explainable: transaction,
      automaticCategoryId,
      automaticSource: hasText(scheduleCategory) ? 'schedule' : 'rule',
      payeeCategoryId,
    }),
  };
}
