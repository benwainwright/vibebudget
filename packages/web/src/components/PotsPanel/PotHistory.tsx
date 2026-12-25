import type { PotStatus } from '#src/components/PotSelect/PotSelect.tsx';
import { HistoryRow } from './HistoryRow.tsx';

const TRANSFERS_SHOWN = 5;

interface PotHistoryProperties {
  readonly data: PotStatus;
  readonly potName: (id: string) => string;
}

export function PotHistory({ data, potName }: PotHistoryProperties) {
  return (
    data.recent.length > 0 && (
      <table data-testid="pot-history" style={{ borderCollapse: 'collapse' }}>
        <tbody>
          {data.recent.slice(0, TRANSFERS_SHOWN).map((transfer) => (
            <HistoryRow key={transfer.id} transfer={transfer} potName={potName} />
          ))}
        </tbody>
      </table>
    )
  );
}
