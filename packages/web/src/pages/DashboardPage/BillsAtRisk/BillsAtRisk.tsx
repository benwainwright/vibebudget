import { Flex } from 'antd';
import { Link } from 'react-router';
import { Muted } from '#src/components/core/Muted.tsx';
import { formatDate } from '#src/lib/format.ts';
import { DashboardCard } from '#src/pages/DashboardPage/DashboardCard/DashboardCard.tsx';
import { BillRisk } from './BillRisk/BillRisk.tsx';
import { useBillsAtRisk } from './useBillsAtRisk.ts';

export function BillsAtRisk() {
  const { dashboard } = useBillsAtRisk();
  if (!dashboard || dashboard.billsAtRisk.length === 0) {
    return null;
  }
  const { fromPay, from, to } = dashboard.period;
  return (
    <DashboardCard
      title="Bills at risk"
      extra={
        <Muted small>
          {fromPay ? 'This pay period' : 'This month'}: {formatDate(from)} to {formatDate(to)}
        </Muted>
      }
    >
      <Flex vertical gap={12}>
        <Flex component="ul" className="plain-list" vertical gap={12}>
          {dashboard.billsAtRisk.map((risk) => (
            <BillRisk key={risk.categoryId} risk={risk} />
          ))}
        </Flex>
        <Link to="/budget">Assign money in the budget</Link>
      </Flex>
    </DashboardCard>
  );
}
