import { recognises, type Matchable, type RecurringTransaction, type Rule } from './matching.ts';
import { matchesQueryText, NO_NAMES, type QueryNames } from './query/index.ts';
import { SPLIT_CATEGORY_ID } from './types.ts';

/** What became of a schedule whose query matches the transaction. */
export type ScheduleOutcome =
  /** The first to match, and it gives a category: it decides the category. */
  | 'sets-category'
  /** The first to match, with no category of its own: the transaction is linked to it, and rules decide the category. */
  | 'links-only'
  /** Matches too, but an earlier schedule claimed the transaction. */
  | 'earlier-schedule';

/** What became of a rule whose query matches the transaction. */
export type RuleOutcome =
  /** Turned off, so it does nothing. */
  | 'disabled'
  /** Renames the payee or sets the memo, and sets no category. */
  | 'no-category'
  /** The first to match: it decides the category. */
  | 'sets-category'
  /** Its category is ignored because a matching schedule has one. */
  | 'schedule-first'
  /** An earlier rule set the category. */
  | 'earlier-rule'
  /** A transfer to the account the transaction is already in, which would go nowhere. */
  | 'same-account';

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
  /** What it renames the payee to; null when it doesn't. */
  payee: string | null;
  /** True when it is the rule that renamed the payee. An earlier matching rename wins over later ones. */
  renamed: boolean;
  outcome: RuleOutcome;
}

/**
 * Where the transaction's category most likely came from:
 * - `schedule`, `rule` or `payee`: what that step gives now is its category.
 * - `hand`: you chose it yourself, so rules and schedules leave it alone.
 * - `split` and `none`: split by hand, or no category at all.
 * - `other`: not what rules and schedules give now. Either they have changed
 *   since they last ran, or it came some other way, such as a move to or from
 *   a savings pot or a rule or schedule that no longer matches.
 */
export type CategorySource = 'schedule' | 'rule' | 'payee' | 'hand' | 'split' | 'none' | 'other';

/** Why a transaction has the category it has: each step automatic categorising takes, in order. */
export interface CategoryExplanation {
  categoryId: string | null;
  /**
   * The name of the schedule the transaction is linked to, when that isn't the
   * one that matches first now: a link, once made, stays.
   */
  otherLinkedSchedule: string | null;
  /** Every schedule whose query matches, in the order they are tried. */
  schedules: ScheduleStep[];
  /** Every rule whose query matches, in the order they are tried. */
  rules: RuleStep[];
  /** The category of the last earlier transaction to the same payee, used when no schedule or rule gives one. */
  payeeCategoryId: string | null;
  /** What a schedule or rule gives the transaction now; null when neither does. Unless you chose its category, applying rules gives it this. */
  automaticCategoryId: string | null;
  source: CategorySource;
}

/** The parts of a saved transaction an explanation needs. */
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

/** Whether a rule could set the transaction's category, if nothing before it does. */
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
  // The payee's last category is used only when no schedule or rule gives one.
  return automaticCategoryId === null && categoryId === payeeCategoryId ? 'payee' : 'other';
}

/**
 * Explains a transaction's category with the rules and schedules as they are
 * now, tried in the order importing and applying rules try them: rules that
 * rename the payee, then schedules, then rules that set a category, then the
 * category last used for the payee (`payeeCategoryId`, on import only).
 * The payee is matched as saved, which is after any renaming.
 */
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
