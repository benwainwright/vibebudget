import { Loading } from '#src/components/core/Loading.tsx';
import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { Flex } from 'antd';
import { Link } from 'react-router';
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
      <Muted>
        No accounts yet.{' '}
        <Link to="/settings/accounts" style={{ textDecoration: 'underline' }}>
          Add one
        </Link>
        . <GuideLink />
      </Muted>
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
