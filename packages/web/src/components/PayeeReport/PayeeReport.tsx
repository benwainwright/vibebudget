import { LoadFailed } from '#src/components/LoadFailed/LoadFailed.tsx';
import { PayeeTable } from './PayeeTable.tsx';

import { PayeeFilters } from './PayeeFilters.tsx';
import { Loading } from '#src/components/Loading.tsx';
import { Flex } from 'antd';
import { ReportHeading } from '#src/components/ReportTable/ReportHeading/ReportHeading.tsx';

import { Outdated } from '#src/components/Outdated/Outdated.tsx';
import { NoMatches } from '#src/components/NoMatches.tsx';
import { NoSpending } from '#src/components/NoSpending.tsx';
import { Muted } from '#src/components/Muted.tsx';

import { MoreRows } from '#src/components/MoreRows/MoreRows.tsx';
import { usePayeeReport } from './usePayeeReport.ts';

export function PayeeReport() {
  const { report, search, setSearch, grouping, setGrouping, data, shown, drawn, showMore, months, what, transactionsOf } = usePayeeReport();

  return (
    <Flex vertical gap={16}>
      <ReportHeading>
        What went to each payee, after refunds, the most first. Income and transfers between accounts aren’t spending; a split’s parts count
        for their own payees.
      </ReportHeading>
      <PayeeFilters shown={shown} grouping={grouping} setGrouping={setGrouping} what={what} search={search} setSearch={setSearch} />
      {grouping === 'tag' && (
        <Muted small>A payee with more than one tag counts under each, so the tags can add up to more than was spent.</Muted>
      )}
      {report.error && <LoadFailed what="your spending" error={report.error} />}
      {report.isPending && <Loading />}
      {report.data && shown.length === 0 && (data.rows.length === 0 ? <NoSpending /> : <NoMatches what={`${what}s`} search={search} />)}
      <Outdated isOutdated={report.isPlaceholderData}>
        <PayeeTable shown={shown} what={what} grouping={grouping} months={months} drawn={drawn} transactionsOf={transactionsOf} />
      </Outdated>
      <MoreRows more={drawn < shown.length} onMore={showMore} />
    </Flex>
  );
}
