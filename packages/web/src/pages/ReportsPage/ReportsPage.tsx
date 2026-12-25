import { useSearchParams, Navigate } from 'react-router';
import { Flex, Tabs } from 'antd';
import { PageHeader } from '../../components/PageHeader/PageHeader.tsx';
import { TableOutlined, ShopOutlined } from '@ant-design/icons';
import { SpendingTable } from './SpendingTable/SpendingTable.tsx';
import { PayeeReport } from '../../components/PayeeReport/PayeeReport.tsx';

const TABS = ['spending', 'payees'] as const;

export function ReportsPage() {
  const [parameters, setParameters] = useSearchParams();
  const tab = TABS.find((value) => value === parameters.get('tab')) ?? 'spending';
  if (parameters.get('tab') === 'forecast') {
    const rest = new URLSearchParams(parameters);
    rest.delete('tab');
    return <Navigate to={`/forecast?${rest}`} replace />;
  }
  return (
    <Flex vertical gap={16}>
      <PageHeader title="Reports" />
      <Tabs
        activeKey={tab}
        onTabClick={(value) => {
          const next = new URLSearchParams(parameters);
          next.set('tab', value);
          setParameters(next);
        }}
        destroyOnHidden
        items={[
          {
            key: 'spending',
            label: 'Spending by category',
            icon: <TableOutlined aria-hidden />,
            children: <SpendingTable />,
          },
          {
            key: 'payees',
            label: 'Spending by payee',
            icon: <ShopOutlined aria-hidden />,
            children: <PayeeReport />,
          },
        ]}
      />
    </Flex>
  );
}
