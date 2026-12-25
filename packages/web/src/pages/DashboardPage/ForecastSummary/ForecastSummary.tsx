import { useForecast } from '../../../queries/use-queries.ts';
import { Link } from 'react-router';
import { Alert, Skeleton, Flex, Typography } from 'antd';
import { CheckCircleTwoTone, CloseCircleTwoTone, WarningTwoTone } from '@ant-design/icons';
import { balanceTitle, balanceReason, firstShort } from '../../../components/BudgetBalance/balance-text.ts';
import { formatDate, money } from '../../../lib/format.ts';
import { Muted } from '../../../components/Muted/Muted.tsx';
import { Amount } from '../../../components/Amount/Amount.tsx';

export const FORECAST_MONTHS = 12;

export function ForecastSummary() {
  const forecast = useForecast({ months: String(FORECAST_MONTHS) });
  const link = <Link to={`/forecast?months=${String(FORECAST_MONTHS)}`}>See the forecast</Link>;
  if (forecast.error) return <Alert type="error" title={forecast.error.message} />;
  if (!forecast.data) return <Skeleton active paragraph={{ rows: 1 }} />;
  const { firstShortDay, firstEmptyDay, lowest, funding } = forecast.data;
  return (
    <Flex vertical gap={6} data-testid="forecast-summary">
      {funding.balances ? (
        <Flex gap={8} align="center">
          <CheckCircleTwoTone aria-hidden twoToneColor="#52c41a" />
          <Typography.Text strong>{balanceTitle(funding)}</Typography.Text>
        </Flex>
      ) : (
        <Flex gap={8} align="center">
          <CloseCircleTwoTone aria-hidden twoToneColor="#ff4d4f" />
          <Typography.Text strong type="danger">
            {balanceTitle(funding)}
          </Typography.Text>
        </Flex>
      )}
      <Typography.Text>
        {balanceReason(funding)} {funding.gaps[0] && firstShort(funding.gaps[0])}
      </Typography.Text>
      {firstShortDay !== null && (
        <Flex gap={8} align="center">
          <WarningTwoTone aria-hidden twoToneColor={firstEmptyDay ? '#ff4d4f' : '#faad14'} />
          <Typography.Text strong type={firstEmptyDay ? 'danger' : 'warning'}>
            {firstEmptyDay
              ? `Money drops below zero on ${formatDate(firstEmptyDay)}`
              : `You’d need money set aside for longer targets on ${formatDate(firstShortDay)}`}
          </Typography.Text>
        </Flex>
      )}
      {firstShortDay !== null && firstEmptyDay !== null && firstShortDay < firstEmptyDay && (
        <Typography.Text type="warning">
          You’d be using money set aside for longer targets from {formatDate(firstShortDay)}.
        </Typography.Text>
      )}
      <Muted small>
        At its lowest, on {formatDate(lowest.date)}, you’d have <Amount value={lowest.balance} />
        {lowest.setAside > 0 ? `, and ${money(lowest.setAside)} set aside for longer targets` : ''}.
      </Muted>
      {link}
    </Flex>
  );
}
