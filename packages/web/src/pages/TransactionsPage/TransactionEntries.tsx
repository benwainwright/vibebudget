import { TransactionRow } from '#src/components/domain/transactions/TransactionRow/TransactionRow.tsx';
import { TransfersRow } from '#src/components/features/transactions/TransfersRow/TransfersRow.tsx';
import type { useTransactionsPage } from './useTransactionsPage.ts';

type TransactionEntriesProperties = Readonly<
  Pick<ReturnType<typeof useTransactionsPage>, 'context' | 'shownEntries' | 'openDays' | 'toggleDay'>
>;

export function TransactionEntries({ context, shownEntries, openDays, toggleDay }: TransactionEntriesProperties) {
  return (
    <>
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
