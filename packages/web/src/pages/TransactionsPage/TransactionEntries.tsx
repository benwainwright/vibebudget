import { PendingRow } from '#src/components/PendingRow/PendingRow.tsx';
import { TransactionRow } from '#src/components/TransactionRow/TransactionRow.tsx';
import { TransfersRow } from '#src/components/TransfersRow/TransfersRow.tsx';
import { PendingNote } from './PendingNote.tsx';
import type { useTransactionsPage } from './useTransactionsPage.ts';

type TransactionEntriesProperties = Readonly<
  Pick<ReturnType<typeof useTransactionsPage>, 'pendingRows' | 'context' | 'shownEntries' | 'openDays' | 'toggleDay'>
>;

export function TransactionEntries({ pendingRows, context, shownEntries, openDays, toggleDay }: TransactionEntriesProperties) {
  return (
    <>
      {pendingRows.map(({ payment, balance }) => (
        <PendingRow key={`pending-${payment.importId}`} payment={payment} balance={balance} context={context} />
      ))}
      {pendingRows.length > 0 && <PendingNote context={context} />}
      {shownEntries.map((entry) =>
        entry.kind === 'transaction' ? (
          <TransactionRow key={entry.transaction.id} transaction={entry.transaction} context={context} />
        ) : (
          <TransfersRow
            key={`transfers-${entry.date}`}
            date={entry.date}
            transfers={entry.transfers}
            balance={entry.balance}
            open={openDays.has(entry.date)}
            onToggle={() => {
              toggleDay(entry.date);
            }}
            context={context}
          />
        ),
      )}
    </>
  );
}
