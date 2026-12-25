import { Loading } from '../../Loading/Loading.tsx';
import { ErrorBoundary } from '../../ErrorBoundary/ErrorBoundary.tsx';
import { Failed } from '../../Failed/Failed.tsx';
import { Suspense, lazy } from 'react';
import type { Forecast } from '@budget/core';

const ForecastCharts = lazy(() => import('../../ForecastCharts/ForecastCharts.tsx'));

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
