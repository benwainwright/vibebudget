import { type Transaction, type Category, type Account, TRANSFER_CATEGORY_ID, originalPayee } from '@budget/core';
import { useCategoryExplanation } from '../../queries/use-queries.ts';
import { Alert, Spin, Flex, Typography } from 'antd';
import { categoryName } from '../../lib/labels.ts';
import { verdict, SCHEDULE_OUTCOMES, RULE_OUTCOMES } from './verdict.tsx';
import { Muted } from '../Muted/Muted.tsx';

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
  const why = explanation.data;
  const name = (categoryId: string | null, transferAccountId: string | null = null) =>
    categoryName({
      categoryId: categoryId === TRANSFER_CATEGORY_ID && transferAccountId ? `${TRANSFER_CATEGORY_ID}:${transferAccountId}` : categoryId,
      categories,
      accounts,
    });
  const renamer = why.rules.find((rule) => rule.renamed);
  const setters = why.rules.filter((rule) => rule.outcome !== 'no-category');

  return (
    <Flex vertical gap={12}>
      <Alert type="info" title={verdict({ why, transaction, name, accounts })} />
      <ol style={{ margin: 0, paddingInlineStart: 20 }}>
        <li>
          <Typography.Text strong>Rules that rename the payee: </Typography.Text>
          {renamer ? `“${renamer.name}” renamed it to “${String(renamer.payee)}”.` : 'none renamed it.'}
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
