import { Flex } from 'antd';
import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { Loading } from '#src/components/core/Loading.tsx';
import { Outdated } from '#src/components/core/Outdated/Outdated.tsx';
import { NoSpending } from '#src/components/features/reports/NoSpending.tsx';
import { ReportHeading } from '#src/components/features/reports/ReportTable/ReportHeading/ReportHeading.tsx';
import { TrendDetails } from './TrendDetails.tsx';
import { useTrendsReport } from './useTrendsReport.ts';

export function TrendsReport() {
  const { error, isLoading, isOutdated, isAny, ...trends } = useTrendsReport();
  return (
    <Flex vertical gap={16}>
      <ReportHeading>
        What came in and went out each month, and what all your accounts held at the end of it, on and off the budget. This month is as it
        stands today. Transfers between accounts aren’t counted as money in or out.
      </ReportHeading>
      {error && <LoadFailed what="your trends" error={error} />}
      {isLoading && !error && <Loading />}
      {!isLoading && !error && !isAny && <NoSpending />}
      {isAny && (
        <Outdated isOutdated={isOutdated}>
          <TrendDetails {...trends} />
        </Outdated>
      )}
    </Flex>
  );
}
