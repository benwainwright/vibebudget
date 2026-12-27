import { Loading } from '#src/components/core/Loading.tsx';
import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { Flex } from 'antd';
import { ButtonLink } from '#src/components/core/ButtonLink/ButtonLink.tsx';
import { GuideLink } from '#src/components/domain/help/GuideLink.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import { AccountBalances } from './AccountBalances/AccountBalances.tsx';
import { useBalances } from './useBalances.ts';

export function Balances() {
  const { error, isLoading, sections } = useBalances();
  if (error) {
    return <LoadFailed what="your balances" />;
  }
  if (isLoading) {
    return <Loading />;
  }
  if (sections.length === 0) {
    return (
      <Flex vertical gap={8} align="start">
        <Muted>
          No accounts yet. <GuideLink />
        </Muted>
        <ButtonLink to="/settings/accounts">Add an account</ButtonLink>
      </Flex>
    );
  }
  return (
    <Flex vertical gap={16}>
      {sections.map((section) => (
        <AccountBalances key={section.title} {...section} />
      ))}
    </Flex>
  );
}
