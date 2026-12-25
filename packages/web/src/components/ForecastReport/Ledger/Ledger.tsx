import type { Forecast } from '@budget/core';
import { LedgerHead } from '../LedgerHead/LedgerHead.tsx';
import { OpeningRow } from '../OpeningRow/OpeningRow.tsx';
import { SetAsideRow } from '../SetAsideRow/SetAsideRow.tsx';
import { EventRow } from '../EventRow/EventRow.tsx';

interface LedgerProperties {
  readonly data: Forecast;
  readonly isNarrow: boolean;
}

export function Ledger({ isNarrow, data }: LedgerProperties) {
  return (
    <div className="app-table-wrap">
      <table className="app-table ledger" aria-label="Ledger">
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
