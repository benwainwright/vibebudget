import { useDashboard } from '../../../queries/use-queries.ts';
import { card } from '../DashboardPage.tsx';
import { Flex, Typography, Tag } from 'antd';
import { WarningTwoTone } from '@ant-design/icons';
import { money, formatDate } from '../../../lib/format.ts';
import { PanelLink } from '../../../components/PanelLink/PanelLink.tsx';
import { Muted } from '../../../components/Muted/Muted.tsx';
import { Link } from 'react-router';

export function BillsAtRisk() {
  const { data } = useDashboard();
  if (!data || data.billsAtRisk.length === 0) return null;
  return card({
    title: 'Bills at risk',
    children: (
      <Flex vertical gap={12}>
        {data.billsAtRisk.map((risk) => (
          <Flex key={risk.categoryId} vertical gap={2} data-testid={`risk-${risk.name}`}>
            <Flex justify="space-between" gap={8}>
              <Flex gap={6} align="center">
                <WarningTwoTone aria-hidden twoToneColor="#fa8c16" />
                <Typography.Text strong>{risk.name}</Typography.Text>
              </Flex>
              <Flex gap={12} align="center">
                <Typography.Text type="danger">{money(risk.short)} short</Typography.Text>
                <PanelLink to={`/cover/${risk.categoryId}`} aria-label={`Fund ${risk.name}`}>
                  Fund
                </PanelLink>
              </Flex>
            </Flex>
            <Muted small>
              {risk.available < 0
                ? `Overspent by ${money(-risk.available)}, with ${money(risk.needed)} of bills to pay`
                : `Has ${money(risk.available)} for ${money(risk.needed)} of bills`}
            </Muted>
            {risk.payments.map((payment) => (
              <Flex key={`${payment.recurringId}-${payment.date}`} gap={6} align="center" style={{ paddingLeft: 22 }}>
                <Typography.Text style={{ fontSize: 12 }}>
                  {payment.name}, {money(-(payment.amount as number))} on {formatDate(payment.date)}
                </Typography.Text>
                {payment.status === 'late' && <Tag color="red">Late</Tag>}
              </Flex>
            ))}
          </Flex>
        ))}
        <Link to="/budget">Assign money in the budget</Link>
      </Flex>
    ),
    extra: (
      <Muted small>
        {data.period.fromPay ? 'This pay period' : 'This month'}: {formatDate(data.period.from)} to {formatDate(data.period.to)}
      </Muted>
    ),
  });
}
