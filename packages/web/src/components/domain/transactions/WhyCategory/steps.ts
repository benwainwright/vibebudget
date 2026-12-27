import {
  hasText,
  originalPayee,
  valueFor,
  type CategoryExplanation,
  type RuleOutcome,
  type RuleStep,
  type ScheduleOutcome,
  type ScheduleStep,
  type Transaction,
} from '@budget/core';

export interface Finding {
  key: string;
  text: string;
  isUsed: boolean;
}

export interface Step {
  label: string;
  isDecider: boolean;
  findings: Finding[];
}

export type NameCategory = (categoryId: string | null, transferAccountId?: string | null) => string;

interface StepsInput {
  why: CategoryExplanation;
  transaction: Transaction;
  name: NameCategory;
}

const SCHEDULE_FINDINGS: Record<ScheduleOutcome, (schedule: string, category: string) => string> = {
  'sets-category': (schedule, category) => `“${schedule}” gives ${category}`,
  'links-only': (schedule) => `“${schedule}” matches, but has no category to give`,
  'earlier-schedule': (schedule) => `“${schedule}” matches too, but comes later in the list`,
};

const RULE_FINDINGS: Record<
  Exclude<RuleOutcome, 'no-category'>,
  (rule: string, category: string) => string
> = {
  disabled: (rule) => `“${rule}” matches, but is turned off`,
  'sets-category': (rule, category) => `“${rule}” gives ${category}`,
  'schedule-first': (rule, category) =>
    `“${rule}” would give ${category}, but the scheduled payment comes first`,
  'earlier-rule': (rule, category) =>
    `“${rule}” would give ${category}, but comes later in the list`,
  'same-account': (rule) => `“${rule}” is skipped, as it would be a transfer to this same account`,
};

const unused = (text: string): Finding => ({ key: text, text, isUsed: false });

const orNone = (findings: Finding[]): Finding[] =>
  findings.length === 0 ? [unused('None match')] : findings;

function renameText({ rename }: CategoryExplanation): string {
  if (rename === null) {
    return 'No rule renamed it';
  }
  const { from, ruleName } = rename;
  if (from === null) {
    return `Perhaps by “${String(ruleName)}”, but the bank’s name wasn’t kept`;
  }
  const change = hasText(from) ? `From “${from}”` : 'From a blank name';
  return ruleName === null ? `${change}, but not by a current rule` : `${change} by “${ruleName}”`;
}

const nameStep = ({ why }: StepsInput): Step => ({
  label: 'Renamed',
  isDecider: false,
  findings: [{ key: 'rename', text: renameText(why), isUsed: why.rename !== null }],
});

const scheduleFinding = (
  { id, name: schedule, categoryId, outcome }: ScheduleStep,
  name: NameCategory,
): Finding => ({
  key: id,
  text: valueFor(SCHEDULE_FINDINGS, outcome)(schedule, name(categoryId)),
  isUsed: outcome === 'sets-category',
});

const otherLink = ({ otherLinkedSchedule }: CategoryExplanation): Finding[] =>
  hasText(otherLinkedSchedule)
    ? [unused(`Still linked to “${otherLinkedSchedule}”, from before`)]
    : [];

const scheduleStep = ({ why, name }: StepsInput): Step => ({
  label: 'Scheduled payment',
  isDecider: why.source === 'schedule',
  findings: [
    ...orNone(why.schedules.map((schedule) => scheduleFinding(schedule, name))),
    ...otherLink(why),
  ],
});

function ruleFindings(
  { id, name: rule, categoryId, transferAccountId, outcome }: RuleStep,
  name: NameCategory,
): Finding[] {
  if (outcome === 'no-category') {
    return [];
  }
  const text = valueFor(RULE_FINDINGS, outcome)(rule, name(categoryId, transferAccountId));
  return [{ key: id, text, isUsed: outcome === 'sets-category' }];
}

const ruleStep = ({ why, name }: StepsInput): Step => ({
  label: 'Rule',
  isDecider: why.source === 'rule',
  findings: orNone(why.rules.flatMap((rule) => ruleFindings(rule, name))),
});

const lastUsedStep = ({ why, transaction, name }: StepsInput): Step => ({
  label: 'Last used',
  isDecider: why.source === 'payee',
  findings: [
    hasText(why.payeeCategoryId)
      ? {
          key: 'payee',
          text: `${name(why.payeeCategoryId)}, for “${originalPayee(transaction)}”`,
          isUsed: why.source === 'payee',
        }
      : unused(`Nothing earlier for “${originalPayee(transaction)}”`),
  ],
});

export const stepsOf = (input: StepsInput): Step[] => [
  nameStep(input),
  scheduleStep(input),
  ruleStep(input),
  lastUsedStep(input),
];
