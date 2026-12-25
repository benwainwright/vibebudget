import { ForecastLoading } from './ForecastLoading.tsx';
import { BalanceNote } from './BalanceNote.tsx';
import { Ledger } from './Ledger/Ledger.tsx';

import { Updating } from './Updating/Updating.tsx';
import { MonthTable } from './MonthTable.tsx';

import { LazyCharts } from './LazyCharts.tsx';
import { ForecastDates } from './ForecastDates.tsx';

import { type Scenario } from '@budget/core';

import { Flex, Alert } from 'antd';

import { Muted } from '#src/components/Muted.tsx';

import { BudgetBalance } from '#src/components/BudgetBalance/BudgetBalance.tsx';
import { LowestPoint } from './LowestPoint/LowestPoint.tsx';

import { useForecastReport } from './useForecastReport.ts';

export interface ForecastReportProperties {
  readonly scenario: Scenario | null;
}

export function ForecastReport({ scenario }: ForecastReportProperties) {
  const { range, isNarrow, report, data, isUpdating, show } = useForecastReport({ scenario });
  return (
    <Flex vertical gap={16}>
      <ForecastDates range={range} show={show} />
      {report.error && <Alert type="error" title={report.error.message} />}
      {report.isPending && <ForecastLoading />}
      {data && (
        <Updating isUpdating={isUpdating}>
          <Flex vertical gap={16}>
            <BudgetBalance funding={data.funding} subject={scenario ? `“${scenario.name}”` : undefined} />
            <LowestPoint forecast={data} />
            <LazyCharts data={data} />
            <MonthTable data={data} />
            {data.events.length === 0 ? (
              <Muted>Nothing is expected in or out in this time. Add schedules or targets to see them here.</Muted>
            ) : (
              <Ledger isNarrow={isNarrow} data={data} />
            )}
            <BalanceNote />
          </Flex>
        </Updating>
      )}
    </Flex>
  );
}
