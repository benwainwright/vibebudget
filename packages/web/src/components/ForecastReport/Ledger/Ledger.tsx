import { clsx } from 'clsx';
import styles from './Ledger.module.css';
import type { Forecast } from '@budget/core';
import { LedgerHead } from '#src/components/ForecastReport/LedgerHead.tsx';
import { OpeningRow } from '#src/components/ForecastReport/OpeningRow.tsx';
import { SetAsideRow } from '#src/components/ForecastReport/SetAsideRow.tsx';
import { EventRow } from '#src/components/ForecastReport/EventRow.tsx';
import { PageTable } from '#src/components/PageTable/PageTable.tsx';
import { MoreRows } from '#src/components/MoreRows/MoreRows.tsx';
import { useLedger } from './useLedger.ts';

interface LedgerProperties {
  readonly data: Forecast;
  readonly isNarrow: boolean;
}

export function Ledger({ isNarrow, data }: LedgerProperties) {
  const { events, hasMore, showMore } = useLedger(data);
  return (
    <>
      <PageTable label="Ledger table">
        <table className={clsx('app-table', styles['ledger'])} aria-label="Ledger">
          <LedgerHead isNarrow={isNarrow} />
          <tbody>
            <OpeningRow data={data} isNarrow={isNarrow} />
            <SetAsideRow data={data} isNarrow={isNarrow} />
            {events.map((event, index) => (
              <EventRow key={index} data={data} isNarrow={isNarrow} event={event} />
            ))}
          </tbody>
        </table>
      </PageTable>
      <MoreRows more={hasMore} onMore={showMore} />
    </>
  );
}
