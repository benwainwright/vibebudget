import type { Forecast } from '@budget/core';
import { Suspense } from 'react';
import { Loading } from '#src/components/core/Loading.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import { BalanceNote } from './BalanceNote.tsx';
import { LazyCharts } from './LazyCharts.tsx';
import { Ledger } from './Ledger/Ledger.tsx';
import { MonthTable } from './MonthTable.tsx';

interface ForecastDetailsProperties {
  readonly isNarrow: boolean;
  readonly data: Forecast;
}

export function ForecastDetails({ isNarrow, data }: ForecastDetailsProperties) {
  return (
    <Suspense fallback={<Loading />}>
      <LazyCharts data={data} />
      <MonthTable data={data} />
      {data.events.length === 0 ? (
        <Muted>
          Nothing is expected in or out in this time. Add scheduled payments or targets to see them
          here.
        </Muted>
      ) : (
        <Ledger isNarrow={isNarrow} data={data} />
      )}
      <BalanceNote />
    </Suspense>
  );
}
