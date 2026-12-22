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
  const matches = (query: string) => matchesQueryText(query, transaction, names);

  const matchingSchedules = recurring.filter((schedule) => recognises(schedule, transaction, names));
  const first = matchingSchedules[0];
  const scheduleCategory = first?.categoryId ?? null;
  const schedules = matchingSchedules.map((schedule): ScheduleStep => ({
    id: schedule.id,
    name: schedule.name,
    categoryId: schedule.categoryId,
    outcome: schedule !== first ? 'earlier-schedule' : schedule.categoryId ? 'sets-category' : 'links-only',
  }));

  let renamer: Rule | undefined;
  let setter: Rule | undefined;
  const ruleSteps = rules
    .filter((rule) => matches(rule.query))
    .map((rule): RuleStep => {
      const renamed = rule.enabled && rule.payee !== null && !renamer;
      if (renamed) renamer = rule;
      let outcome: RuleOutcome;
      if (!rule.enabled) outcome = 'disabled';
      else if (rule.categoryId === null) outcome = 'no-category';
      else if (rule.transferAccountId === transaction.accountId) outcome = 'same-account';
      else if (scheduleCategory) outcome = 'schedule-first';
      else if (setter) outcome = 'earlier-rule';
      else {
        setter = rule;
        outcome = 'sets-category';
      }
      return {
        id: rule.id,
        name: rule.name,
        categoryId: rule.categoryId,
        transferAccountId: rule.transferAccountId,
        payee: rule.payee,
        renamed,
        outcome,
      };
    });

  const automaticCategoryId = scheduleCategory ?? setter?.categoryId ?? null;
  const current = transaction.categoryId;
  let source: CategorySource;
  if (current === null) source = 'none';
  else if (current === SPLIT_CATEGORY_ID) source = 'split';
  else if (transaction.categoryByHand) source = 'hand';
  else if (current === automaticCategoryId) source = scheduleCategory ? 'schedule' : 'rule';
  // The payee's last category is used only when no schedule or rule gives one.
  else if (automaticCategoryId === null && current === payeeCategoryId) source = 'payee';
  else source = 'other';

  return {
    categoryId: current,
    otherLinkedSchedule:
      transaction.recurringId === null || transaction.recurringId === first?.id
        ? null
        : (recurring.find((schedule) => schedule.id === transaction.recurringId)?.name ?? null),
    schedules,
    rules: ruleSteps,
    payeeCategoryId,
    automaticCategoryId,
    source,
  };
}
