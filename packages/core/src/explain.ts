import { hasText } from '#src/text.ts';
import {
  isRecognised,
  underEachName,
  type Matchable,
  type RecurringTransaction,
  type Rule,
} from './matching.ts';
import { isQueryTextMatch, NO_NAMES, type QueryNames } from './query/match.ts';
import { originalPayee } from './transfers.ts';
import { SPLIT_CATEGORY_ID } from './types.ts';

export type ScheduleOutcome = 'sets-category' | 'links-only' | 'earlier-schedule';

export type RuleOutcome =
  'disabled' | 'no-category' | 'sets-category' | 'schedule-first' | 'earlier-rule' | 'same-account';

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
  outcome: RuleOutcome;
}

export interface PayeeRename {
  from: string | null;
  ruleName: string | null;
}

export type CategorySource = 'schedule' | 'rule' | 'payee' | 'hand' | 'split' | 'none' | 'other';

export interface CategoryExplanation {
  categoryId: string | null;
  rename: PayeeRename | null;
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
  originalPayee?: string;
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

const ruleDetails = ({ id, name, categoryId, transferAccountId }: Rule) => ({
  id,
  name,
  categoryId,
  transferAccountId,
});

interface RenameOfInput {
  transaction: Explainable;
  rules: readonly Rule[];
  names: QueryNames;
}

function renameOf({ transaction, rules, names }: RenameOfInput): PayeeRename | null {
  const current = originalPayee(transaction);
  const from = transaction.bankPayee ?? null;
  const givingThisName = rules.filter((rule) => rule.enabled && rule.payee === current);
  if (from === null) {
    const [possible] = givingThisName;
    return possible ? { from, ruleName: possible.name } : null;
  }
  if (from === current) {
    return null;
  }
  const asItCame = { ...transaction, payee: from, originalPayee: from };
  const renamer = givingThisName.find((rule) =>
    isQueryTextMatch({ text: rule.query, item: asItCame, names }),
  );
  return { from, ruleName: renamer?.name ?? null };
}

const canSetCategory = (rule: Rule, transaction: Explainable): boolean =>
  rule.enabled && rule.categoryId !== null && rule.transferAccountId !== transaction.accountId;

interface RuleOutcomeInput {
  rule: Rule;
  transaction: Explainable;
  scheduleCategory: string | null;
  setter: Rule | undefined;
}

function ruleOutcome({
  rule,
  transaction,
  scheduleCategory,
  setter,
}: RuleOutcomeInput): RuleOutcome {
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

function ruleSteps({
  matchingRules,
  transaction,
  scheduleCategory,
  setter,
}: RuleStepsInput): RuleStep[] {
  return matchingRules.map((rule) => ({
    ...ruleDetails(rule),
    outcome: ruleOutcome({ rule, transaction, scheduleCategory, setter }),
  }));
}

interface NameOfOtherLinkedInput {
  recurring: readonly RecurringTransaction[];
  recurringId: string | null;
  first: RecurringTransaction | undefined;
}

function nameOfOtherLinked({
  recurring,
  recurringId,
  first,
}: NameOfOtherLinkedInput): string | null {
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

interface MatchesOfInput extends Pick<ExplainCategoryInput, 'transaction' | 'rules' | 'recurring'> {
  names: QueryNames;
}

function matchesOf({ transaction, rules, recurring, names }: MatchesOfInput) {
  const versions = underEachName(transaction);
  return {
    matchingRules: rules.filter((rule) =>
      versions.some((item) => isQueryTextMatch({ text: rule.query, item, names })),
    ),
    matchingSchedules: recurring.filter((schedule) =>
      versions.some((version) => isRecognised({ schedule, transaction: version, names })),
    ),
  };
}

export function explainCategory({
  transaction,
  rules,
  recurring,
  payeeCategoryId,
  names = NO_NAMES,
}: ExplainCategoryInput): CategoryExplanation {
  const { matchingRules, matchingSchedules } = matchesOf({ transaction, rules, recurring, names });
  const first = matchingSchedules[0];
  const scheduleCategory = first?.categoryId ?? null;
  const setter = hasText(scheduleCategory)
    ? undefined
    : matchingRules.find((rule) => canSetCategory(rule, transaction));
  const automaticCategoryId = scheduleCategory ?? setter?.categoryId ?? null;
  return {
    categoryId: transaction.categoryId,
    rename: renameOf({ transaction, rules, names }),
    otherLinkedSchedule: nameOfOtherLinked({
      recurring,
      recurringId: transaction.recurringId,
      first,
    }),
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
