import { clsx } from 'clsx';
import styles from './Ledger.module.css';
import type { Forecast } from '@budget/core';
import { LedgerHead } from '#src/components/ForecastReport/LedgerHead.tsx';
import { OpeningRow } from '#src/components/ForecastReport/OpeningRow.tsx';
import { SetAsideRow } from '#src/components/ForecastReport/SetAsideRow.tsx';
import { EventRow } from '#src/components/ForecastReport/EventRow.tsx';

interface LedgerProperties {
  readonly data: Forecast;
  readonly isNarrow: boolean;
}

export function Ledger({ isNarrow, data }: LedgerProperties) {
  return (
    <div className="app-table-wrap">
      <table className={clsx('app-table', styles['ledger'])} aria-label="Ledger">
        <LedgerHead isNarrow={isNarrow} />
        <tbody>
          <OpeningRow data={data} isNarrow={isNarrow} />
          <SetAsideRow data={data} isNarrow={isNarrow} />
          {data.events.map((event, index) => (
            <EventRow key={index} data={data} isNarrow={isNarrow} event={event} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
