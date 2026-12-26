import { Alert, Flex, Skeleton } from 'antd';
import { Link } from 'react-router';
import { GuideLink } from '#src/components/GuideLink.tsx';
import { Muted } from '#src/components/Muted.tsx';
import { AccountBalances } from './AccountBalances/AccountBalances.tsx';
import { useBalances } from './useBalances.ts';

export function Balances() {
  const { error, isLoading, sections } = useBalances();
  if (error) {
    return <Alert type="error" title={error.message} />;
  }
  if (isLoading) {
    return <Skeleton active />;
  }
  if (sections.length === 0) {
    return (
      <Muted>
        No accounts yet. <Link to="/settings/accounts">Add one</Link>. <GuideLink />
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
