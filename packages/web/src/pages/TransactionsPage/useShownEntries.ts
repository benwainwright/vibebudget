import { withOrder, type Transaction, type TransactionSort } from '@budget/core';
import { useDrawnRows } from '../../components/MoreRows/useDrawnRows.ts';
import { collapseTransfers, entryTransactions, type Entry } from '../../components/TransfersRow/transfer-groups.ts';
import { useCollapseTransfers } from '../../components/TransfersRow/useCollapseTransfers.ts';

interface ShownEntriesInput {
  rows: Transaction[];
  sort: TransactionSort;
  queryText: string;
}

const apart = (transaction: Transaction): Entry => ({ kind: 'transaction', transaction });

export function useShownEntries({ rows, sort, queryText }: ShownEntriesInput) {
  const { drawn, showMore } = useDrawnRows();
  const [collapse, setCollapse] = useCollapseTransfers();
  const canCollapse = sort === 'date' && withOrder(queryText, null).trim() === '';
  const entries = canCollapse && collapse ? collapseTransfers(rows) : rows.map((transaction) => apart(transaction));
  const shownEntries = entries.slice(0, drawn);
  const shownRows = shownEntries.flatMap((entry) => entryTransactions(entry));
  return { canCollapse, collapse, setCollapse, shownEntries, shownRows, isMoreDrawable: drawn < entries.length, showMore };
}
