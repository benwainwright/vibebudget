import { ErrorBoundary } from '#src/components/core/ErrorBoundary.tsx';
import { Failed } from '#src/components/core/Failed.tsx';
import { lazy } from 'react';
import type { Forecast } from '@budget/core';
import { loadCharts } from './load-charts.ts';

const ForecastCharts = lazy(loadCharts);

interface LazyChartsProperties {
  readonly data: Forecast;
}

export function LazyCharts({ data }: LazyChartsProperties) {
  return (
    <ErrorBoundary fallback={<Failed title="The graphs couldn’t be shown" />}>
      <ForecastCharts forecast={data} />
    </ErrorBoundary>
  );
}
