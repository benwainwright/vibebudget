import type { Dashboard } from '@budget/core';
import { Flex } from 'antd';
import { Muted } from '#src/components/core/Muted.tsx';
import { formatMoneyAmount } from '#src/lib/format.ts';
import { BillPayment } from './BillPayment.tsx';
import { RiskHeading } from './RiskHeading.tsx';

export interface BillRiskProperties {
  readonly risk: Dashboard['billsAtRisk'][number];
}

export function BillRisk({ risk }: BillRiskProperties) {
  return (
    <Flex component="li" vertical gap={2} data-testid={`risk-${risk.name}`}>
      <RiskHeading risk={risk} />
      <Muted small>
        {risk.available < 0
          ? `Overspent by ${formatMoneyAmount(-risk.available)}, with ${formatMoneyAmount(risk.needed)} of bills to pay`
          : `Has ${formatMoneyAmount(risk.available)} for ${formatMoneyAmount(risk.needed)} of bills`}
      </Muted>
      {risk.payments.map((payment) => (
        <BillPayment key={`${payment.recurringId}-${payment.date}`} payment={payment} />
      ))}
    </Flex>
  );
}
