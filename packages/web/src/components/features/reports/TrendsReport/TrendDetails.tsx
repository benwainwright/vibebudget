import { Flex } from 'antd';
import { lazy, Suspense } from 'react';
import { ErrorBoundary } from '#src/components/core/ErrorBoundary.tsx';
import { Failed } from '#src/components/core/Failed.tsx';
import { Loading } from '#src/components/core/Loading.tsx';
import { BalanceTable } from './BalanceTable.tsx';
import { loadTrendCharts } from './load-trend-charts.ts';
import type { useTrendsReport } from './useTrendsReport.ts';

const TrendCharts = lazy(loadTrendCharts);

type TrendDetailsProperties = Readonly<Pick<ReturnType<typeof useTrendsReport>, 'flows' | 'worth' | 'months' | 'accounts'>>;

export function TrendDetails({ flows, worth, months, accounts }: TrendDetailsProperties) {
  return (
    <Suspense fallback={<Loading />}>
      <Flex vertical gap={16}>
        <ErrorBoundary fallback={<Failed title="The graphs couldn’t be shown" />}>
          <TrendCharts flows={flows} worth={worth} />
        </ErrorBoundary>
        <BalanceTable months={months} accounts={accounts} worth={worth} />
      </Flex>
    </Suspense>
  );
}
