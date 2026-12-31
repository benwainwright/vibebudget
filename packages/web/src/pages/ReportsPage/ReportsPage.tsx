import { hasText } from '@budget/core';
import { DiffOutlined, LineChartOutlined, ScheduleOutlined, ShopOutlined, TableOutlined } from '@ant-design/icons';
import { Flex, Tabs } from 'antd';
import { Navigate } from 'react-router';
import { PageHeader } from '#src/components/core/PageHeader/PageHeader.tsx';
import { PayeeReport } from '#src/components/features/reports/PayeeReport/PayeeReport.tsx';
import { RegularReport } from '#src/components/features/reports/RegularReport/RegularReport.tsx';
import { TrendsReport } from '#src/components/features/reports/TrendsReport/TrendsReport.tsx';
import { ChangesTable } from './ChangesTable/ChangesTable.tsx';
import { SpendingTable } from './SpendingTable/SpendingTable.tsx';
import { useReportsPage } from './useReportsPage.ts';

const ITEMS = [
  {
    key: 'spending',
    label: 'Spending by category',
    icon: <TableOutlined aria-hidden className="hide-narrow" />,
    children: <SpendingTable />,
  },
  { key: 'payees', label: 'Spending by payee', icon: <ShopOutlined aria-hidden className="hide-narrow" />, children: <PayeeReport /> },
  { key: 'changes', label: 'Changes', icon: <DiffOutlined aria-hidden className="hide-narrow" />, children: <ChangesTable /> },
  { key: 'trends', label: 'Trends', icon: <LineChartOutlined aria-hidden className="hide-narrow" />, children: <TrendsReport /> },
  {
    key: 'regular',
    label: 'Regular payments',
    icon: <ScheduleOutlined aria-hidden className="hide-narrow" />,
    children: <RegularReport />,
  },
];

export function ReportsPage() {
  const { tab, forecast, chooseTab } = useReportsPage();
  if (hasText(forecast)) {
    return <Navigate to={forecast} replace />;
  }
  return (
    <Flex vertical gap={16}>
      <PageHeader title="Reports" />
      <Tabs activeKey={tab} onTabClick={chooseTab} destroyOnHidden items={ITEMS} />
    </Flex>
  );
}
