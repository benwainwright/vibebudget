import { HISTORY_SHOWS, valueFor, type HistoryShow } from '@budget/core';
import { Segmented } from 'antd';
import { PageHeader } from '#src/components/core/PageHeader/PageHeader.tsx';
import type { useHistoryPage } from './useHistoryPage.ts';

const LABELS: Record<HistoryShow, string> = {
  all: 'All',
  auto: 'Auto budget',
  budget: 'Budget',
  pots: 'Pots',
};

type HistoryHeaderProperties = Readonly<Pick<ReturnType<typeof useHistoryPage>, 'show' | 'choose'>>;

export function HistoryHeader({ show, choose }: HistoryHeaderProperties) {
  return (
    <PageHeader
      title="History"
      extra={
        <Segmented
          aria-label="Show"
          value={show}
          options={HISTORY_SHOWS.map((value) => ({ value, label: valueFor(LABELS, value) }))}
          onChange={choose}
        />
      }
    />
  );
}
