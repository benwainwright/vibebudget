import {
  originalPayee,
  TRANSFER_CATEGORY_ID,
  type Account,
  type CategoryExplanation,
  type Category,
  type RuleOutcome,
  type RuleStep,
  type ScheduleOutcome,
  type ScheduleStep,
  type Transaction,
} from '@budget/core';
import { Alert, Flex, Spin, Typography } from 'antd';
import { categoryName } from '../../labels.ts';
import { useCategoryExplanation } from '../../queries.ts';
import { Muted } from '../../ui.tsx';

const SCHEDULE_OUTCOMES: Record<ScheduleOutcome, string> = {
  'sets-category': 'matches first and gives the category, so rules’ categories are ignored',
  'links-only': 'matches first and is linked, but has no category, so the rules decide',
  'earlier-schedule': 'matches too, but an earlier schedule claimed it',
};

const RULE_OUTCOMES: Record<RuleOutcome, string> = {
  disabled: 'matches, but is turned off',
  'no-category': 'sets no category',
  'sets-category': 'is the first to match, so it sets the category',
  'schedule-first': 'matches, but the schedule’s category comes first',
  'earlier-rule': 'matches, but an earlier rule set the category',
  'same-account': 'matches, but would be a transfer to this same account, so it is skipped',
};

/** Why a transaction has its category: the rules, schedules and payee history that decide it, in the order they apply. */
export function WhyCategory({
  transaction,
  categories,
  accounts,
}: {
  transaction: Transaction;
  categories: Category[];
  accounts: Account[] | undefined;
}) {
  const explanation = useCategoryExplanation(transaction.id);
  if (explanation.error) return <Alert type="error" title={explanation.error.message} />;
  if (!explanation.data) return <Spin />;
  const why = explanation.data as CategoryExplanation;
  const name = (categoryId: string | null, transferAccountId: string | null = null) =>
    categoryName(
      categoryId === TRANSFER_CATEGORY_ID && transferAccountId ? `${TRANSFER_CATEGORY_ID}:${transferAccountId}` : categoryId,
      categories,
      accounts,
    );
  const renamer = why.rules.find((rule) => rule.renamed);
  const setters = why.rules.filter((rule) => rule.outcome !== 'no-category');

  return (
    <Flex vertical gap={12}>
      <Alert type="info" title={verdict(why, transaction, name, accounts)} />
      <ol style={{ margin: 0, paddingInlineStart: 20 }}>
        <li>
          <Typography.Text strong>Rules that rename the payee: </Typography.Text>
          {renamer ? `“${renamer.name}” renamed it to “${renamer.payee}”.` : 'none renamed it.'}
        </li>
        <li>
          <Typography.Text strong>Schedules: </Typography.Text>
          {why.schedules.length === 0 && 'none match.'}
          <ul>
            {why.schedules.map((schedule) => (
              <li key={schedule.id}>
                “{schedule.name}” ({name(schedule.categoryId)}) {SCHEDULE_OUTCOMES[schedule.outcome]}.
              </li>
            ))}
          </ul>
          {why.otherLinkedSchedule && (
            <Muted small>It’s linked to “{why.otherLinkedSchedule}”, which doesn’t come first now. A link, once made, stays.</Muted>
          )}
        </li>
        <li>
          <Typography.Text strong>Rules that set a category: </Typography.Text>
          {setters.length === 0 && 'none match.'}
          <ul>
            {setters.map((rule) => (
              <li key={rule.id}>
                “{rule.name}” ({name(rule.categoryId, rule.transferAccountId)}) {RULE_OUTCOMES[rule.outcome]}.
              </li>
            ))}
          </ul>
        </li>
        <li>
          <Typography.Text strong>The payee’s last category: </Typography.Text>
          {why.payeeCategoryId
            ? `${name(why.payeeCategoryId)}, from the last earlier payment to “${originalPayee(transaction)}”.`
            : `no earlier payment to “${originalPayee(transaction)}” has one.`}{' '}
          <Muted small>Used only when nothing above gives a category, and only as the transaction comes in from the bank.</Muted>
        </li>
      </ol>
      <Muted small>
        This uses the rules and schedules as they are now. Applying rules gives a transaction what they say, replacing its category, unless
        you chose that category yourself (here or while the payment was pending), or it’s a split or a transfer. Choosing no category hands
        it back to them.
      </Muted>
    </Flex>
  );
}

/** One sentence on where the category came from. */
function verdict(
  why: CategoryExplanation,
  transaction: Transaction,
  name: (categoryId: string | null, transferAccountId?: string | null) => string,
  accounts: Account[] | undefined,
): string {
  const current = name(why.categoryId, transaction.transferAccountId);
  const pot = accounts?.find((account) => account.id === transaction.transferAccountId);
  if (pot?.pot?.spentOn && pot.pot.spentOn === why.categoryId) {
    return `Money put in ${pot.name} counts as spent on ${current}. You can change that on the pot’s page.`;
  }
  switch (why.source) {
    case 'schedule':
      return `The schedule “${(why.schedules[0] as ScheduleStep).name}” gave it ${current}. A schedule’s category comes before any rule’s.`;
    case 'rule':
      return `The rule “${(why.rules.find((rule) => rule.outcome === 'sets-category') as RuleStep).name}” gave it ${current}.`;
    case 'payee':
      return `No schedule or rule gives it a category, so it took ${current}, the category last used for “${originalPayee(transaction)}”.`;
    case 'hand':
      return `You chose ${current} yourself, so rules and schedules leave it alone. Choose no category to hand it back to them.`;
    case 'split':
      return 'It was split across categories by hand.';
    case 'none':
      return why.automaticCategoryId
        ? `It has no category. The rules and schedules would now give it ${name(why.automaticCategoryId)}: Apply rules on the Rules page fills it in.`
        : 'It has no category: no schedule or rule matches, and its payee had no earlier category when it came in.';
    case 'other':
      return why.automaticCategoryId
        ? `${current} isn’t what the rules and schedules give it now (${name(why.automaticCategoryId)}): they have changed since it got it. Apply rules on the Rules page changes it.`
        : `No rule or schedule gives it ${current} now. It came from one that has since changed, from a move to or from a savings pot, or was chosen before the app noted who chose a category.`;
  }
}
