import { Flex } from 'antd';
import { ButtonLink } from '#src/components/core/ButtonLink/ButtonLink.tsx';
import { EmptyPage } from '#src/components/core/EmptyPage.tsx';
import { HowThisWorks } from '#src/components/core/HowThisWorks/HowThisWorks.tsx';
import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { Loading } from '#src/components/core/Loading.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import { RegularTable } from './RegularTable.tsx';
import { useRegularReport } from './useRegularReport.ts';

export function RegularReport() {
  const { error, isLoading, isAny, costs } = useRegularReport();
  return (
    <Flex vertical gap={16}>
      <HowThisWorks>
        What your scheduled payments come to if they carry on as they are, the most a year first. Payments due more or less often than once
        a month are spread evenly. One-off payments and those that have ended aren’t counted. Where the amount varies, the last one is used.
      </HowThisWorks>
      {error && <LoadFailed what="your scheduled payments" error={error} />}
      {isLoading && !error && <Loading />}
      {!isLoading && !error && !isAny && (
        <EmptyPage action={<ButtonLink to="/settings/scheduled">Go to Scheduled payments</ButtonLink>}>
          Bills, wages and other payments that repeat are added up here once you schedule them.
        </EmptyPage>
      )}
      {isAny && <RegularTable costs={costs} />}
      {costs.unknown.length > 0 && <Muted small>Not counted, as nothing has been paid yet: {costs.unknown.join(', ')}.</Muted>}
    </Flex>
  );
}
