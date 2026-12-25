import { PayeeReason } from './PayeeReason/PayeeReason.tsx';
import { RuleReasons } from './RuleReasons/RuleReasons.tsx';
import { ScheduleReasons } from './ScheduleReasons/ScheduleReasons.tsx';
import { useWhyCategory, type WhyCategoryProperties } from './useWhyCategory.ts';

import { Alert, Spin, Flex, Typography } from 'antd';

import { verdict } from './verdict.tsx';
import { Muted } from '../Muted/Muted.tsx';

export function WhyCategory({ transaction, categories, accounts }: WhyCategoryProperties) {
  const { error, why, name } = useWhyCategory({ transaction, categories, accounts });
  if (error) return <Alert type="error" title={error.message} />;
  if (!why) return <Spin />;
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
        <ScheduleReasons name={name} why={why} />
        <RuleReasons name={name} setters={setters} />
        <PayeeReason name={name} transaction={transaction} why={why} />
      </ol>
      <Muted small>
        This uses the rules and schedules as they are now. Applying rules gives a transaction what they say, replacing its category, unless
        you chose that category yourself (here or while the payment was pending), or it’s a split or a transfer. Choosing no category hands
        it back to them.
      </Muted>
    </Flex>
  );
}
