import { Loading } from '../Loading.tsx';
import { ErrorBoundary } from '../ErrorBoundary.tsx';
import { Failed } from '../Failed.tsx';
import { Suspense, lazy } from 'react';
import type { Forecast } from '@budget/core';

const ForecastCharts = lazy(() => import('../ForecastCharts/ForecastCharts.tsx'));

interface LazyChartsProperties {
  readonly data: Forecast;
}

export function LazyCharts({ data }: LazyChartsProperties) {
  return (
    <ErrorBoundary fallback={<Failed title="The graphs couldn’t be shown" />}>
      <Suspense fallback={<Loading />}>
        <ForecastCharts forecast={data} />
      </Suspense>
    </ErrorBoundary>
  );
}
