import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { ForecastLoading } from './ForecastLoading.tsx';
import { ForecastDetails } from './ForecastDetails.tsx';

import { Updating } from './Updating/Updating.tsx';
import { ForecastDates } from './ForecastDates.tsx';

import { type Scenario } from '@budget/core';

import { Flex } from 'antd';

import { DrawnAfter } from '#src/components/core/FirstRows/DrawnAfter.tsx';

import { BudgetBalance } from '#src/components/domain/forecast/BudgetBalance/BudgetBalance.tsx';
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
      {report.error && <LoadFailed what="the forecast" error={report.error} />}
      {report.isPending && <ForecastLoading />}
      {data && (
        <Updating isUpdating={isUpdating}>
          <Flex vertical gap={16}>
            <BudgetBalance
              funding={data.funding}
              subject={scenario ? `“${scenario.name}”` : undefined}
            />
            <LowestPoint forecast={data} />
            <DrawnAfter>
              <ForecastDetails isNarrow={isNarrow} data={data} />
            </DrawnAfter>
          </Flex>
        </Updating>
      )}
    </Flex>
  );
}
