import { Alert, Flex, Skeleton } from 'antd';
import { Link } from 'react-router';
import { Muted } from '../../../components/Muted.tsx';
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
        No accounts yet. <Link to="/accounts">Add one</Link>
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
