import type { Dashboard } from '@budget/core';
import { Flex } from 'antd';
import { Muted } from '../../../../components/Muted/Muted.tsx';
import { money } from '../../../../lib/format.ts';
import { BillPayment } from './BillPayment/BillPayment.tsx';
import { RiskHeading } from './RiskHeading/RiskHeading.tsx';

export interface BillRiskProperties {
  readonly risk: Dashboard['billsAtRisk'][number];
}

export function BillRisk({ risk }: BillRiskProperties) {
  return (
    <Flex vertical gap={2} data-testid={`risk-${risk.name}`}>
      <RiskHeading risk={risk} />
      <Muted small>
        {risk.available < 0
          ? `Overspent by ${money(-risk.available)}, with ${money(risk.needed)} of bills to pay`
          : `Has ${money(risk.available)} for ${money(risk.needed)} of bills`}
      </Muted>
      {risk.payments.map((payment) => (
        <BillPayment key={`${payment.recurringId}-${payment.date}`} payment={payment} />
      ))}
    </Flex>
  );
}
